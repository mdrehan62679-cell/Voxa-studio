"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, Download, AlertTriangle } from "lucide-react";
import { formatTime } from "@/lib/format";

let decodeCtx: AudioContext | null = null;
function getDecodeContext(): AudioContext {
  if (!decodeCtx) decodeCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  return decodeCtx;
}

/** Deterministic pseudo-waveform used only when decoding fails. */
function pseudoPeaks(seedStr: string, n: number): number[] {
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const peaks: number[] = [];
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const base = (s / 4294967296) * 0.65 + 0.2;
    peaks.push(Math.min(1, base * (0.75 + 0.35 * Math.sin(i * 0.55))));
  }
  return peaks;
}

export function WaveformPlayer({
  src,
  downloadName = "voxa-generation.mp3",
  autoPlay = false,
  height = 64,
  className = "",
}: {
  src: string;
  downloadName?: string;
  autoPlay?: boolean;
  height?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  // ── Decode audio for the waveform ──────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setPeaks(null);
    setFailed(false);
    fetch(src)
      .then((r) => r.arrayBuffer())
      .then((buf) => getDecodeContext().decodeAudioData(buf.slice(0)))
      .then((audioBuffer) => {
        if (cancelled) return;
        const raw = audioBuffer.getChannelData(0);
        const buckets = 110;
        const step = Math.floor(raw.length / buckets) || 1;
        const out: number[] = [];
        for (let i = 0; i < buckets; i++) {
          let max = 0;
          const start = i * step;
          for (let j = start; j < Math.min(start + step, raw.length); j += 16) {
            const v = Math.abs(raw[j]);
            if (v > max) max = v;
          }
          out.push(Math.max(0.06, Math.min(1, max * 1.35)));
        }
        setPeaks(out);
      })
      .catch(() => {
        if (!cancelled) setPeaks(pseudoPeaks(src.slice(0, 64), 110));
      });
    return () => { cancelled = true; };
  }, [src]);

  // ── Draw the waveform ──────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const data = peaks;
    if (!canvas || !data) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    if (canvas.width !== Math.floor(width * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? currentTime / duration : 0;
    const barWidth = Math.max(2, (width / data.length) - 2.2);
    for (let i = 0; i < data.length; i++) {
      const x = (i * width) / data.length;
      const h = Math.max(3, data[i] * height * 0.92);
      const y = (height - h) / 2;
      const played = i / data.length <= progress;
      ctx.fillStyle = played ? "#0a0a0a" : "#d9d9d9";
      ctx.shadowBlur = played ? 6 : 0;
      ctx.shadowColor = "rgba(0,0,0,0.0)";
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, h, 99);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }, [peaks, currentTime, duration, height]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [draw]);

  // ── Playback ───────────────────────────────────────────────────────
  useEffect(() => {
    if (autoPlay) audioRef.current?.play().catch(() => undefined);
  }, [autoPlay, src]);

  const tick = useCallback(() => {
    const audio = audioRef.current;
    if (audio) setCurrentTime(audio.currentTime);
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => setFailed(true));
    } else {
      audio.pause();
    }
  };

  const seek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || duration === 0) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = frac * duration;
    setCurrentTime(audio.currentTime);
  };

  const barHeight = useMemo(() => ({ height: `${height}px` }), [height]);

  return (
    <div ref={wrapRef} className={`w-full ${className}`}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => { setPlaying(true); cancelAnimationFrame(rafRef.current); rafRef.current = requestAnimationFrame(tick); }}
        onPause={() => { setPlaying(false); cancelAnimationFrame(rafRef.current); }}
        onEnded={() => { setPlaying(false); setCurrentTime(0); cancelAnimationFrame(rafRef.current); }}
        onError={() => setFailed(true)}
      />
      <div className="flex items-center gap-3">
        <button
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime text-[#ffffff] transition-transform hover:scale-105 active:scale-95 shadow-[0_6px_20px_-6px_rgba(215,247,97,0.6)]"
        >
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
        </button>

        <div className="relative min-w-0 flex-1">
          {peaks ? (
            <canvas
              ref={canvasRef}
              className="block w-full cursor-pointer"
              style={barHeight}
              height={height}
              onClick={seek}
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              onKeyDown={(e) => {
                const audio = audioRef.current;
                if (!audio) return;
                if (e.key === "ArrowRight") audio.currentTime = Math.min(duration, audio.currentTime + 2);
                if (e.key === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 2);
              }}
            />
          ) : (
            <div className="skeleton w-full" style={barHeight} aria-hidden="true" />
          )}
          <div className="mt-1 flex items-center justify-between font-mono text-[0.62rem] tabular-nums text-muted">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <a
          href={src}
          download={downloadName}
          aria-label="Download audio"
          title="Download MP3"
          className="icon-btn h-10 w-10 shrink-0"
        >
          <Download size={17} />
        </a>
      </div>
      {failed && (
        <p className="mt-2 flex items-center gap-1.5 text-[0.72rem] text-amber-400/90">
          <AlertTriangle size={13} /> This audio could not be loaded. Try generating again.
        </p>
      )}
    </div>
  );
}
