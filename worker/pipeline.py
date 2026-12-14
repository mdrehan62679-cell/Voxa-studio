"""Dubbing pipeline: link -> download -> split voices from music -> transcribe (auto language)
-> diarize speakers -> translate -> cast a different voice per speaker -> synthesize ->
place without overlap -> duck the music under the dub -> mux onto the original video."""
import asyncio, glob, json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

import numpy as np

from casting import cast_speakers
from timeline import Clip, plan, render_from_files, SR

WORK = os.environ.get("WORK_DIR", "/data/jobs")
HF_TOKEN = os.environ.get("HF_TOKEN", "")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "large-v3")
TTS_CONCURRENCY = int(os.environ.get("TTS_CONCURRENCY", "24"))
REQUIRE_SEPARATION = os.environ.get("REQUIRE_SEPARATION", "1") == "1"
MAX_HEIGHT = int(os.environ.get("MAX_HEIGHT", "2160"))  # 4K source stays 4K; nothing is upscaled
GOOGLE_CODE = {"zh": "zh-CN"}


@dataclass
class Seg:
    start: float
    end: float
    text: str
    speaker: str = "S0"
    translated: str = ""
    audio: str = ""
    duration: float = 0.0


@dataclass
class Job:
    job_id: str
    url: str
    source_lang: str
    target_lang: str
    voice_gender: str = "male"
    status: str = "queued"
    stage: str = "queued"
    progress: float = 0.0
    message: str | None = None
    detected_lang: str | None = None
    title: str | None = None
    output: str | None = None
    speakers: int = 0

    def set(self, stage: str, progress: float, message: str | None = None):
        self.status, self.stage, self.progress = "running", stage, progress
        if message is not None:
            self.message = message


def sh(cmd: list[str], **kw):
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def duration_of(path: str) -> float:
    return float(sh(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]).stdout.strip())


# ── 1. download ──────────────────────────────────────────────────────────────
def download(job: Job, d: str) -> str:
    out = os.path.join(d, "source.%(ext)s")
    cmd = [sys.executable, "-m", "yt_dlp", "-f", f"bv*[height<={MAX_HEIGHT}]+ba/b[height<={MAX_HEIGHT}]/b",
           "--merge-output-format", "mkv", "--concurrent-fragments", "16", "--no-playlist",
           "--print-to-file", "%(title)s", os.path.join(d, "title.txt"), "-o", out, job.url]
    if os.environ.get("YT_COOKIES"):
        cmd[3:3] = ["--cookies", os.environ["YT_COOKIES"]]
    sh(cmd)
    files = [f for f in glob.glob(os.path.join(d, "source.*")) if not f.endswith(".part")]
    if not files:
        raise RuntimeError("Download produced no file")
    try:
        job.title = open(os.path.join(d, "title.txt"), encoding="utf-8").read().strip()[:200]
    except OSError:
        pass
    return files[0]


# ── 2. audio + separation ───────────────────────────────────────────────────
def extract_audio(video: str, d: str) -> str:
    wav = os.path.join(d, "orig.wav")
    sh(["ffmpeg", "-y", "-v", "error", "-i", video, "-vn", "-ac", "2", "-ar", "44100", wav])
    return wav


def separate(wav: str, d: str, job: Job) -> tuple[str, str]:
    """Splits into vocals / no_vocals with Demucs, 20-minute pieces so memory stays flat."""
    piece_dir = os.path.join(d, "pieces"); os.makedirs(piece_dir, exist_ok=True)
    sh(["ffmpeg", "-y", "-v", "error", "-i", wav, "-f", "segment", "-segment_time", "1200", "-c", "copy",
        os.path.join(piece_dir, "p%04d.wav")])
    pieces = sorted(glob.glob(os.path.join(piece_dir, "p*.wav")))
    out_dir = os.path.join(d, "demucs")
    for i, p in enumerate(pieces):
        sh([sys.executable, "-m", "demucs", "--two-stems=vocals", "-n", "htdemucs", "-o", out_dir, p])
        job.set("separating", 10 + 20 * (i + 1) / len(pieces))
    voc, bg = [], []
    for p in pieces:
        name = os.path.splitext(os.path.basename(p))[0]
        voc.append(os.path.join(out_dir, "htdemucs", name, "vocals.wav"))
        bg.append(os.path.join(out_dir, "htdemucs", name, "no_vocals.wav"))

    def concat(files, out):
        lst = out + ".txt"
        open(lst, "w").write("".join(f"file '{f}'\n" for f in files))
        sh(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out])
        return out
    return concat(voc, os.path.join(d, "vocals.wav")), concat(bg, os.path.join(d, "music.wav"))


# ── 3. transcribe (language auto-detected) + diarize ─────────────────────────
def transcribe(vocals: str, job: Job) -> tuple[list[dict], str]:
    from faster_whisper import WhisperModel
    import torch
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    model = WhisperModel(WHISPER_MODEL, device=dev, compute_type="float16" if dev == "cuda" else "int8")
    lang = None if job.source_lang == "auto" else job.source_lang
    segs, info = model.transcribe(vocals, language=lang, vad_filter=True, word_timestamps=True,
                                  condition_on_previous_text=False, beam_size=5)
    total = duration_of(vocals)
    words: list[dict] = []
    for s in segs:
        for w in (s.words or []):
            words.append({"s": w.start, "e": w.end, "t": w.word})
        job.set("transcribing", 35 + 20 * min(1.0, s.end / total))
    return words, info.language


def diarize(vocals: str, job: Job):
    """Returns list of (start, end, speaker). Needs HF_TOKEN with the pyannote terms accepted."""
    if not HF_TOKEN:
        return []
    from pyannote.audio import Pipeline
    import torch
    pipe = Pipeline.from_pretrained("pyannote/speaker-diarization-3.1", use_auth_token=HF_TOKEN)
    if torch.cuda.is_available():
        pipe.to(torch.device("cuda"))
    ann = pipe(vocals)
    return [(t.start, t.end, spk) for t, _, spk in ann.itertracks(yield_label=True)]


def build_segments(words: list[dict], turns: list[tuple]) -> list[Seg]:
    def who(t0, t1):
        best, ov = "S0", 0.0
        for a, b, spk in turns:
            o = min(b, t1) - max(a, t0)
            if o > ov:
                best, ov = spk, o
        return best
    segs: list[Seg] = []
    cur: Seg | None = None
    for w in words:
        spk = who(w["s"], w["e"]) if turns else "S0"
        new = cur is None or spk != cur.speaker or w["s"] - cur.end > 0.8 or (w["e"] - cur.start) > 12
        if new:
            if cur:
                segs.append(cur)
            cur = Seg(w["s"], w["e"], w["t"].strip(), spk)
        else:
            cur.text += w["t"]; cur.end = w["e"]
    if cur:
        segs.append(cur)
    return [s for s in segs if s.text.strip()]


def estimate_genders(vocals: str, segs: list[Seg]) -> dict:
    import librosa
    by: dict[str, list[Seg]] = {}
    for s in segs:
        by.setdefault(s.speaker, []).append(s)
    out = {}
    for spk, items in by.items():
        f0s = []
        for s in sorted(items, key=lambda x: -(x.end - x.start))[:6]:
            y, sr = librosa.load(vocals, sr=16000, offset=s.start, duration=min(8, s.end - s.start), mono=True)
            if len(y) < 4000:
                continue
            f = librosa.yin(y, fmin=60, fmax=400, sr=sr)
            f0s.append(float(np.median(f)))
        out[spk] = "female" if f0s and float(np.median(f0s)) > 165 else "male"
    return out


# ── 4. translate ─────────────────────────────────────────────────────────────
def translate(segs: list[Seg], src: str, tgt: str, job: Job):
    from deep_translator import GoogleTranslator
    tr = GoogleTranslator(source=GOOGLE_CODE.get(src, src), target=GOOGLE_CODE.get(tgt, tgt))

    def one(s: Seg):
        for attempt in range(4):
            try:
                s.translated = tr.translate(s.text) or s.text
                return
            except Exception:
                import time; time.sleep(1 + attempt)
        s.translated = s.text
    with ThreadPoolExecutor(16) as ex:
        for i, _ in enumerate(ex.map(one, segs)):
            if i % 50 == 0:
                job.set("translating", 55 + 10 * i / max(1, len(segs)))


# ── 5. synthesize with a different voice per speaker ─────────────────────────
async def synth_all(segs: list[Seg], cast: dict, d: str, job: Job):
    import edge_tts
    sem = asyncio.Semaphore(TTS_CONCURRENCY)
    os.makedirs(os.path.join(d, "tts"), exist_ok=True)
    done = 0

    async def one(i: int, s: Seg):
        nonlocal done
        c = cast[s.speaker]
        path = os.path.join(d, "tts", f"{i:06d}.mp3")
        async with sem:
            for attempt in range(4):
                try:
                    rate = f"{c.rate_pct:+d}%"
                    pitch = f"{c.pitch_hz():+d}Hz"
                    await edge_tts.Communicate(s.translated, c.voice, rate=rate, pitch=pitch).save(path)
                    if os.path.getsize(path) > 600:
                        break
                except Exception:
                    await asyncio.sleep(1 + attempt)
            else:
                path = ""
        s.audio = path
        done += 1
        if done % 25 == 0:
            job.set("synthesizing", 65 + 15 * done / len(segs))
    await asyncio.gather(*(one(i, s) for i, s in enumerate(segs)))


# ── 6. mix: dub on top of music, music ducked under the voice ────────────────
def mix_and_mux(video: str, music: str | None, original: str, dub_pcm: str, d: str, job: Job) -> str:
    dub_wav = os.path.join(d, "dub.wav")
    sh(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", dub_pcm, "-ar", "48000", dub_wav])
    bg = music or original
    bg_filter = "aresample=48000,volume=1.0" if music else "aresample=48000,volume=0.06"
    fc = (f"[0:a]{bg_filter}[bg];"
          "[1:a]highpass=f=70,acompressor=threshold=0.1:ratio=3:attack=5:release=80,aformat=channel_layouts=stereo,asplit=2[dub][key];"
          "[bg][key]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=350:makeup=1[bgd];"
          "[bgd][dub]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95,"
          "loudnorm=I=-16:TP=-1.5:LRA=11[out]")
    mixed = os.path.join(d, "mixed.m4a")
    sh(["ffmpeg", "-y", "-v", "error", "-i", bg, "-i", dub_wav, "-filter_complex", fc, "-map", "[out]",
        "-c:a", "aac", "-b:a", "256k", mixed])
    job.set("encoding", 92)
    out = os.path.join(d, "dubbed.mp4")
    sh(["ffmpeg", "-y", "-v", "error", "-i", video, "-i", mixed, "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "copy", "-metadata", "comment=AI-dubbed with Voxa", "-movflags", "+faststart", out])
    return out


def run(job: Job):
    d = os.path.join(WORK, job.job_id); os.makedirs(d, exist_ok=True)
    try:
        job.set("downloading", 2)
        video = download(job, d)
        job.set("extracting", 8)
        orig = extract_audio(video, d)
        total = duration_of(orig)

        music = vocals = None
        try:
            job.set("separating", 10)
            vocals, music = separate(orig, d, job)
        except Exception as e:
            if REQUIRE_SEPARATION:
                raise RuntimeError(f"Voice/music separation failed, so the dub would overlap the original speech: {e}")
            vocals, music = orig, None
            job.message = "Voice/music separation unavailable; original audio was turned down instead."

        job.set("transcribing", 35)
        words, detected = transcribe(vocals, job)
        job.detected_lang = detected
        if not words:
            raise RuntimeError("No speech was found in this video.")
        turns = diarize(vocals, job)
        segs = build_segments(words, turns)
        if not turns:
            job.message = (job.message or "") + " Speaker detection is off (set HF_TOKEN), so one voice is used for everyone."
        if detected == job.target_lang:
            raise RuntimeError("The video is already in the target language.")

        translate(segs, detected, job.target_lang, job)

        talk: dict[str, float] = {}
        for s in segs:
            talk[s.speaker] = talk.get(s.speaker, 0.0) + (s.end - s.start)
        genders = estimate_genders(vocals, segs) if turns else {k: job.voice_gender for k in talk}
        cast = cast_speakers(talk, genders, job.target_lang)
        job.speakers = len(cast)

        job.set("synthesizing", 65)
        asyncio.run(synth_all(segs, cast, d, job))
        segs = [s for s in segs if s.audio]

        job.set("mixing", 82)
        clips = [Clip(s.start, s.end, s.audio) for s in segs]
        durs = [duration_of(c.path) for c in clips]
        tempos = plan(clips, durs)
        pcm = os.path.join(d, "dub.pcm")
        render_from_files(clips, tempos, total, pcm, progress=lambda p: job.set("mixing", 82 + 8 * p))
        job.output = mix_and_mux(video, music, orig, pcm, d, job)
        job.status, job.stage, job.progress = "done", "done", 100
        # free the heavy intermediates, keep the result
        for junk in ("pieces", "demucs", "tts", "orig.wav", "vocals.wav", "music.wav", "dub.pcm", "dub.wav", "mixed.m4a"):
            p = os.path.join(d, junk)
            shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else (os.path.exists(p) and os.remove(p))
    except Exception as e:  # surface a readable reason to the app
        err = getattr(e, "stderr", None) or str(e)
        job.status, job.stage, job.message = "failed", "failed", str(err)[-400:]
