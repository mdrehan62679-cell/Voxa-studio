import os, subprocess, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import numpy as np
from casting import cast_speakers, Cast
from timeline import Clip, plan, render_from_files, SR


def test_every_speaker_gets_a_different_voice():
    talk = {f"S{i}": 100 - i for i in range(12)}
    genders = {f"S{i}": "male" if i % 3 else "female" for i in range(12)}
    for lang in ("hi", "ur", "en", "es"):
        cast = cast_speakers(talk, genders, lang)
        combos = {(c.voice, c.rate_pct, c.pitch_st) for c in cast.values()}
        assert len(combos) == 12, lang
        assert all(c.gender == genders[s] for s, c in cast.items())


def test_main_speaker_keeps_natural_voice():
    cast = cast_speakers({"A": 500, "B": 10}, {"A": "male", "B": "male"}, "en")
    assert (cast["A"].rate_pct, cast["A"].pitch_st) == (0, 0)


def test_no_dub_overlap_and_fits():
    clips = [Clip(0, 2, "x"), Clip(2.0, 3.0, "x"), Clip(3.1, 4.0, "x"), Clip(10, 12, "x")]
    durs = [3.0, 2.5, 1.0, 1.5]  # first three are longer than their slots
    tempos = plan(clips, durs)
    ends = [c.placed_at + d / t for c, d, t in zip(clips, durs, tempos)]
    for i in range(1, len(clips)):
        assert clips[i].placed_at >= ends[i - 1], "clips overlap"
    assert all(t <= 1.6 for t in tempos)
    assert clips[3].placed_at == 10  # later quiet line stays in sync


def test_render_places_audio_at_the_right_time():
    d = tempfile.mkdtemp()
    p = os.path.join(d, "tone.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-ar", str(SR), p], check=True)
    clips = [Clip(1.0, 2.0, p, placed_at=1.0), Clip(9.5, 10.5, p, placed_at=9.5)]  # second crosses a 10 s block boundary
    out = os.path.join(d, "o.pcm")
    render_from_files(clips, [1.0, 1.0], 12.0, out, block_s=10)
    a = np.fromfile(out, dtype=np.int16)
    assert abs(len(a) - 12 * SR) <= 1
    rms = lambda x: float(np.sqrt(np.mean((x.astype(np.float32) / 32768) ** 2)))
    assert rms(a[: SR // 2]) < 0.001                       # silence before first clip
    assert rms(a[int(1.2 * SR): int(1.8 * SR)]) > 0.05      # tone present
    assert rms(a[int(10.1 * SR): int(10.4 * SR)]) > 0.05    # the clip that crossed the boundary
    assert rms(a[int(11.2 * SR):]) < 0.001
