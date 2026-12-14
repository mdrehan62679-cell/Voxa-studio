"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, UploadCloud, Trash2, FileAudio, Loader2 } from "lucide-react";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { toast } from "@/components/toast";
import { formatTime } from "@/lib/format";

export type VoiceSample = {
  url: string;
  blob: Blob;
  buffer: AudioBuffer | null;
  duration: number;
  name: string;
};

export function SampleRecorder({
  onSampleReady,
  accent = "lime",
}: {
  onSampleReady: (sample: VoiceSample | null) => void;
  accent?: "lime" | "violet";
}) {
  const [status, setStatus] = useState<"idle" | "recording" | "processing" | "ready">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [sample, setSample] = useState<VoiceSample | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const timerRef = useRef<number>(0);
  const objectUrlRef = useRef<string | null>(null);

  const accentText = accent === "lime" ? "text-lime" : "text-violet";

  const cleanupCapture = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
    analyserRef.current = null;
  }, []);

  useEffect(() => () => {
    cleanupCapture();
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, [cleanupCapture]);

  const finalizeBlob = useCallback(async (blob: Blob, name: string) => {
    setStatus("processing");
    const url = URL.createObjectURL(blob);
    objectUrlRef.current = url;
    let buffer: AudioBuffer | null = null;
    let duration = 0;
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const decoded = await new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)().decodeAudioData(arrayBuffer);
      buffer = decoded;
      duration = decoded.duration;
    } catch {
      try {
        const probe = new Audio();
        probe.src = url;
        duration = await new Promise<number>((resolve) => {
          probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? probe.duration : 0);
          probe.onerror = () => resolve(0);
        });
      } catch { duration = 0; }
    }
    const ready: VoiceSample = { url, blob, buffer, duration, name };
    setSample(ready);
    setStatus("ready");
    onSampleReady(ready);
  }, [onSampleReady]);

  const drawLiveWave = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) { rafRef.current = requestAnimationFrame(drawLiveWave); return; }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    ctx.clearRect(0, 0, width, height);
    const bars = Math.min(48, data.length);
    const gap = 3;
    const barWidth = (width - gap * (bars - 1)) / bars;
    for (let i = 0; i < bars; i++) {
      const v = data[i] / 255;
      const h = Math.max(3, v * height);
      ctx.fillStyle = accent === "lime" ? "#0a0a0a" : "#6d5bd0";
      ctx.globalAlpha = 0.55 + v * 0.45;
      ctx.beginPath();
      ctx.roundRect(i * (barWidth + gap), (height - h) / 2, barWidth, h, 99);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    rafRef.current = requestAnimationFrame(drawLiveWave);
  }, [accent]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
        .find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        cleanupCapture();
        finalizeBlob(blob, "recording.webm");
      };
      recorder.start(250);
      recorderRef.current = recorder;

      // live analyser
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      source.connect(analyser);
      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;

      setElapsed(0);
      timerRef.current = window.setInterval(() => setElapsed((t) => t + 0.1), 100);
      setStatus("recording");
      rafRef.current = requestAnimationFrame(drawLiveWave);
    } catch {
      toast("Microphone access was denied. Allow mic permission or upload a file instead.", "error");
    }
  };

  const stopRecording = () => {
    try { recorderRef.current?.stop(); } catch { cleanupCapture(); setStatus("idle"); }
  };

  const acceptFile = useCallback((file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith("audio") && !/\.(mp3|wav|m4a|ogg|flac|webm|aac)$/i.test(file.name)) {
      toast("That doesn't look like an audio file. Try MP3, WAV, M4A or WebM.", "error");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast("Keep samples under 25 MB.", "error");
      return;
    }
    finalizeBlob(file, file.name);
  }, [finalizeBlob]);

  const discard = () => {
    if (objectUrlRef.current) { URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = null; }
    setSample(null);
    setStatus("idle");
    setElapsed(0);
    onSampleReady(null);
  };

  /* ─── Ready state ─── */
  if (status === "ready" && sample) {
    return (
      <div className="rounded-2xl border border-lime/25 bg-lime/[0.04] p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 text-[0.78rem] font-medium text-lime">
            <FileAudio size={16} className="shrink-0" />
            <span className="truncate">{sample.name}{sample.duration > 0 ? ` · ${formatTime(sample.duration)}` : ""}</span>
          </p>
          <button onClick={discard} className="icon-btn h-8 w-8 shrink-0 hover:!border-red-400/40 hover:!text-red-300" aria-label="Discard sample">
            <Trash2 size={15} />
          </button>
        </div>
        <WaveformPlayer src={sample.url} downloadName={sample.name} height={48} className="mt-3" />
        <p className="mt-2 text-[0.65rem] text-muted">Sample locked in — analyze or transform it below.</p>
      </div>
    );
  }

  /* ─── Recording state ─── */
  if (status === "recording") {
    return (
      <div className="rounded-2xl border border-red-400/30 bg-red-400/[0.05] p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[0.78rem] font-semibold text-red-300">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-400" /> Recording… {formatTime(elapsed)}
          </p>
          <button onClick={stopRecording} className="btn h-9 bg-red-400 px-4 text-[0.8rem] font-bold text-[#ffffff] hover:bg-red-300">
            <Square size={13} fill="currentColor" /> Stop
          </button>
        </div>
        <canvas ref={canvasRef} width={560} height={64} className="mt-3 w-full" aria-hidden="true" />
        <p className="text-center text-[0.65rem] text-muted">Speak naturally for 5–30 seconds — a read-out, a story, anything clean.</p>
      </div>
    );
  }

  /* ─── Processing state ─── */
  if (status === "processing") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border hairline bg-panel2 p-8">
        <Loader2 size={26} className="animate-spin text-lime" />
        <p className="text-[0.82rem] text-muted">Decoding your sample…</p>
      </div>
    );
  }

  /* ─── Idle state ─── */
  return (
    <div
      className={`grid gap-3 rounded-2xl border border-dashed p-4 transition-colors sm:grid-cols-2 ${dragOver ? "border-lime/50 bg-lime/[0.05]" : "border-line2 bg-panel2"}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); acceptFile(e.dataTransfer.files?.[0]); }}
    >
      <button
        onClick={startRecording}
        className="group flex flex-col items-center justify-center gap-2.5 rounded-xl border hairline bg-panel3 px-4 py-6 transition-all hover:border-lime/35 hover:bg-lime/[0.04]"
      >
        <span className={`flex h-14 w-14 items-center justify-center rounded-full bg-panel2 ring-1 ring-line2 transition-transform group-hover:scale-110 ${accentText}`}>
          <Mic size={24} strokeWidth={1.8} />
        </span>
        <span className="text-[0.86rem] font-semibold">Record your voice</span>
        <span className="text-[0.65rem] text-muted">Uses your mic · WAV quality</span>
      </button>
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border hairline bg-panel3 px-4 py-6 transition-all hover:border-violet/40 hover:bg-violet/[0.05]">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-panel2 ring-1 ring-line2 text-violet transition-transform hover:scale-110">
          <UploadCloud size={24} strokeWidth={1.8} />
        </span>
        <span className="text-[0.86rem] font-semibold">Upload audio</span>
        <span className="text-[0.65rem] text-muted">MP3 · WAV · M4A · WebM — or drop it here</span>
        <input type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.webm" className="sr-only" onChange={(e) => acceptFile(e.target.files?.[0])} />
      </label>
    </div>
  );
}
