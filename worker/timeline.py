"""Places dubbed clips on a timeline without overlapping each other.

Each clip is time-fitted to its slot, and if a translation still runs long it is pushed
forward (never stacked on top of the previous clip). Rendering is block-wise so a 4-hour
timeline never needs more than a few minutes of audio in memory.
"""
import subprocess
from dataclasses import dataclass
import numpy as np

SR = 24000
GAP = 0.06          # seconds of air between consecutive dubbed clips
MAX_SPEEDUP = 1.35  # beyond this the voice starts to sound rushed
MAX_DRIFT = 2.5     # never let a line start later than this after its original start


@dataclass
class Clip:
    start: float
    end: float
    path: str          # decoded later via ffmpeg
    placed_at: float = 0.0
    samples: int = 0


def decode(path: str, tempo: float = 1.0) -> np.ndarray:
    af = ["-filter:a", f"atempo={tempo:.4f}"] if abs(tempo - 1.0) > 0.01 else []
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, *af, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def plan(clips: list[Clip], durations: list[float]) -> list[float]:
    """Returns the tempo for every clip and fills placed_at. Pure logic, no audio."""
    tempos, cursor = [], 0.0
    order = sorted(range(len(clips)), key=lambda i: clips[i].start)
    res = {}
    for i in order:
        c, d = clips[i], durations[i]
        start = max(c.start, cursor)
        slot = max(0.4, c.end - start)
        tempo = 1.0
        if d > slot:
            tempo = min(MAX_SPEEDUP, d / slot)
        eff = d / tempo
        # if it would still push the timeline too far, speed up a little more (cap 1.6)
        if start + eff - c.end > MAX_DRIFT:
            tempo = min(1.6, d / max(0.4, c.end + MAX_DRIFT - start))
            eff = d / tempo
        c.placed_at = start
        cursor = start + eff + GAP
        res[i] = tempo
    return [res[i] for i in range(len(clips))]


def render_from_files(clips: list[Clip], tempos: list[float], total_seconds: float, out_pcm: str,
                      block_s: int = 600, progress=None) -> None:
    """Writes mono s16le 24 kHz PCM for the whole duration, decoding clips on demand (flat memory).
    A clip that runs across a block boundary is carried into the next block."""
    tail = 30 * SR
    n_blocks = int(total_seconds // block_s) + 1
    carry = np.zeros(tail, dtype=np.float32)
    by_block: dict[int, list[int]] = {}
    for i, c in enumerate(clips):
        by_block.setdefault(int(c.placed_at // block_s), []).append(i)
    with open(out_pcm, "wb") as fh:
        for b in range(n_blocks):
            b0, b1 = b * block_s, min(total_seconds, (b + 1) * block_s)
            n = max(0, int(round((b1 - b0) * SR)))
            buf = np.zeros(n + tail, dtype=np.float32)
            buf[: len(carry)] += carry[: len(buf)]
            for i in by_block.get(b, []):
                c = clips[i]
                data = decode(c.path, tempos[i])
                c.samples = len(data)
                s = int(round((c.placed_at - b0) * SR))
                end = min(len(buf), s + len(data))
                if end <= s:
                    continue
                seg = data[: end - s].copy()
                fade = min(240, len(seg))
                seg[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
                seg[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
                buf[s:end] += seg
            fh.write((np.clip(buf[:n], -1, 1) * 32767).astype(np.int16).tobytes())
            carry = buf[n:n + tail].copy()
            if len(carry) < tail:
                carry = np.pad(carry, (0, tail - len(carry)))
            if progress:
                progress((b + 1) / n_blocks)
