"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Wand2, Loader2, ClipboardPaste, Trash2, Search, Play, Pause, Heart, Check,
  Dices, Download, Gauge, Music2, Volume2, Sparkles, CircleAlert,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { VoiceAvatar } from "@/components/VoiceAvatar";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { playVoicePreview, onPreviewState } from "@/components/voice-preview";
import { toast } from "@/components/toast";
import { truncate } from "@/lib/format";
import type { Voice } from "@/db/schema";

const MAX_CHARS = 5000;
const LANGUAGE_FILTERS = [
  { code: "all", label: "All" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "hi", label: "Hindi" },
  { code: "zh", label: "Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "favorites", label: "Favorites" },
];

const EXPRESSIONS = [
  { label: "Calm", speed: 0.85, pitch: -2 },
  { label: "Newscaster", speed: 1.0, pitch: 0 },
  { label: "Storytime", speed: 0.92, pitch: 1 },
  { label: "Energetic", speed: 1.15, pitch: 3 },
  { label: "Deep & Slow", speed: 0.8, pitch: -4 },
  { label: "Bright", speed: 1.05, pitch: 5 },
];

type RecentItem = { id: string; text: string; voiceName: string; createdAt: string; charCount: number };

export default function StudioPage() {
  const [text, setText] = useState(
    "Welcome to Voxa. Every voice you will ever need, free forever — narrate your story, launch your product, or simply hear your words come alive.",
  );
  const [speed, setSpeed] = useState(1);
  const [pitch, setPitch] = useState(0);
  const [volume, setVolume] = useState(1);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(true);
  const [selectedId, setSelectedId] = useState("en-US-AriaNeural");
  const [query, setQuery] = useState("");
  const [langFilter, setLangFilter] = useState("all");
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<{ src: string; voiceName: string; downloadName: string } | null>(null);
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const resultRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const charCount = text.length;
  const overLimit = charCount > MAX_CHARS;

  // ── Load voices + recent generations ───────────────────────────────
  useEffect(() => {
    fetch("/api/voices?sort=popular")
      .then((r) => r.json())
      .then((data) => setVoices(data.voices ?? []))
      .catch(() => toast("Could not load the voice library.", "error"))
      .finally(() => setVoicesLoading(false));
    fetch("/api/generations")
      .then((r) => r.json())
      .then((data) => setRecent((data.generations ?? []).slice(0, 8)))
      .catch(() => undefined);
    try {
      const saved = window.localStorage.getItem("voxa:selected-voice");
      if (saved) setSelectedId(saved);
    } catch { /* noop */ }
    return onPreviewState((id) => setPreviewingId(id));
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem("voxa:selected-voice", selectedId); } catch { /* noop */ }
  }, [selectedId]);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedId) ?? null,
    [voices, selectedId],
  );

  const filteredVoices = useMemo(() => {
    let list = voices;
    if (langFilter === "favorites") list = list.filter((v) => v.favorite);
    else if (langFilter === "hi") {
      // Hindustani grouping: Hindi + Urdu voices share the same spoken register
      list = list.filter((v) => {
        const lc = v.languageCode.toLowerCase();
        return lc.startsWith("hi") || lc.startsWith("ur");
      });
    } else if (langFilter !== "all") {
      list = list.filter((v) => v.languageCode.toLowerCase().startsWith(langFilter));
    }
    const q = query.trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      list = list.filter((v) => {
        const haystack = [v.name, v.accent, v.language, v.category, v.description, ...(v.tags ?? [])]
          .join(" ")
          .toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      });
    }
    return list;
  }, [voices, langFilter, query]);

  // ── Actions ────────────────────────────────────────────────────────
  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setText((t) => (t ? `${t} ${clip}` : clip));
      else toast("Clipboard is empty.", "info");
    } catch {
      toast("Clipboard access was denied by the browser.", "error");
    }
  };

  const toggleFavorite = async (voice: Voice) => {
    const next = !voice.favorite;
    setVoices((prev) => prev.map((v) => (v.id === voice.id ? { ...v, favorite: next } : v)));
    try {
      await fetch("/api/voices/favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: voice.id, favorite: next }),
      });
    } catch {
      toast("Could not save that favorite.", "error");
    }
  };

  const randomVoice = () => {
    if (voices.length === 0) return;
    const pick = voices[Math.floor(Math.random() * voices.length)];
    setSelectedId(pick.id);
    toast(`${pick.name} selected — say hello.`, "success");
  };

  const generate = useCallback(async () => {
    const clean = text.trim();
    if (!clean || overLimit || generating) return;
    setGenerating(true);
    setResult(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, voiceId: selectedId, speed, pitch, volume, format: "json" }),
      });
      if (!res.ok) {
        // Graceful degradation: play through the on-device speech engine
        const spoke = speakWithDevice(clean, speed);
        toast(
          spoke
            ? "Cloud synthesis is unreachable — played with your device voice instead."
            : "Synthesis failed. Please try again in a moment.",
          "error",
        );
        return;
      }
      const data = (await res.json()) as { id: string; audioBase64: string; voice: string };
      const src = `data:audio/mpeg;base64,${data.audioBase64}`;
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      setResult({ src, voiceName: data.voice, downloadName: `voxa-${selectedId.toLowerCase()}-${stamp}.mp3` });
      setRecent((prev) => [
        { id: data.id, text: clean, voiceName: data.voice, createdAt: new Date().toISOString(), charCount: clean.length },
        ...prev.filter((r) => r.id !== data.id),
      ].slice(0, 8));
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 120);
      toast("Voice generated.", "success");
    } catch {
      const spoke = speakWithDevice(clean, speed);
      toast(spoke ? "Network unreachable — played with your device voice instead." : "Synthesis failed. Check your connection.", "error");
    } finally {
      setGenerating(false);
    }
  }, [text, overLimit, generating, selectedId, speed, pitch, volume]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); generate(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [generate]);

  const sliderFill = (value: number, min: number, max: number) =>
    ({ "--fill": `${(((value - min) / (max - min)) * 100).toFixed(1)}%` } as React.CSSProperties);

  return (
    <AppShell>
      <div className="grid gap-4 p-4 sm:p-6 xl:grid-cols-[1fr_392px] xl:gap-6">
        {/* ══════════ LEFT — Editor ══════════ */}
        <section className="flex flex-col gap-4">
          <div className="panel flex flex-1 flex-col p-4 sm:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline pb-4">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight">Voice <span className="italic text-muted">Studio</span></h1>
                <p className="mt-0.5 text-[0.75rem] text-muted">Type anything. Hear it performed instantly — free, forever.</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handlePaste} className="icon-btn h-9 gap-1.5 px-3 text-[0.75rem] font-semibold text-muted" title="Paste from clipboard">
                  <ClipboardPaste size={15} /> Paste
                </button>
                <button onClick={() => { setText(""); textareaRef.current?.focus(); }} className="icon-btn h-9 w-9" title="Clear text" aria-label="Clear text">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {/* Textarea */}
            <label className="sr-only" htmlFor="script">Your script</label>
            <textarea
              id="script"
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              placeholder="Type or paste the words you want spoken…"
              className="min-h-[150px] w-full flex-1 resize-none bg-transparent pt-4 text-[1.05rem] leading-relaxed text-cream outline-none placeholder:text-dim sm:min-h-[190px]"
            />
            <div className="flex items-center justify-between border-t hairline pt-3">
              <p className={`font-mono text-[0.72rem] tabular-nums ${overLimit ? "font-bold text-red-400" : charCount > MAX_CHARS * 0.85 ? "text-amber-400" : "text-muted"}`}>
                {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
              </p>
              <p className="hidden font-mono text-[0.65rem] text-dim sm:block">⌘/Ctrl + Enter to generate</p>
            </div>
            {overLimit && (
              <p className="mt-2 flex items-center gap-1.5 text-[0.75rem] font-medium text-red-400">
                <CircleAlert size={14} /> Over the limit — split your script into multiple takes, there are no request limits.
              </p>
            )}

            {/* Voice + expression strip */}
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border hairline bg-panel2 p-2.5">
              {selectedVoice ? (
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <VoiceAvatar name={selectedVoice.name} hue={selectedVoice.hue} size={44} />
                  <div className="min-w-0">
                    <p className="truncate text-[0.88rem] font-semibold leading-tight">{selectedVoice.name}
                      <span className="ml-2 font-normal text-muted">{selectedVoice.accent} · {selectedVoice.gender}</span>
                    </p>
                    <p className="truncate text-[0.68rem] text-dim">{selectedVoice.category} — tap a voice on the right to switch</p>
                  </div>
                </div>
              ) : (
                <div className="skeleton h-11 flex-1" />
              )}
              <button onClick={randomVoice} className="icon-btn h-10 gap-1.5 px-3 text-[0.75rem] font-semibold" title="Surprise me">
                <Dices size={16} /> Surprise me
              </button>
            </div>

            {/* Expression presets */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <Sparkles size={13} className="text-dim" />
              {EXPRESSIONS.map((e) => (
                <button key={e.label} onClick={() => { setSpeed(e.speed); setPitch(e.pitch); }} className="chip !py-1.5 text-[0.68rem]">
                  {e.label}
                </button>
              ))}
            </div>

            {/* Sliders */}
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                { icon: Gauge, label: "Speed", value: speed, min: 0.5, max: 2, step: 0.05, display: `${speed.toFixed(2)}×`, onChange: setSpeed },
                { icon: Music2, label: "Pitch", value: pitch, min: -12, max: 12, step: 1, display: `${pitch >= 0 ? "+" : ""}${pitch} st`, onChange: (v: number) => setPitch(Math.round(v)) },
                { icon: Volume2, label: "Volume", value: volume, min: 0.2, max: 1.5, step: 0.05, display: `${Math.round(volume * 100)}%`, onChange: setVolume },
              ].map(({ icon: Icon, label, value, min, max, step, display, onChange }) => (
                <div key={label} className="rounded-2xl border hairline bg-panel2 p-3">
                  <div className="flex items-center justify-between">
                    <label htmlFor={`slider-${label}`} className="flex items-center gap-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-muted">
                      <Icon size={13} /> {label}
                    </label>
                    <span className="rounded-md bg-panel3 px-2 py-0.5 font-mono text-[0.7rem] text-lime">{display}</span>
                  </div>
                  <input
                    id={`slider-${label}`}
                    type="range"
                    min={min} max={max} step={step} value={value}
                    onChange={(e) => onChange(Number(e.target.value))}
                    className="vx-slider mt-3 w-full"
                    style={sliderFill(value, min, max)}
                    aria-valuetext={display}
                  />
                </div>
              ))}
            </div>

            {/* Generate */}
            <div ref={resultRef} className="mt-5 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={generate}
                  disabled={generating || !text.trim() || overLimit}
                  className="btn btn-primary h-14 flex-1 justify-center text-base font-bold tracking-tight sm:flex-none sm:px-10"
                >
                  {generating ? (
                    <><Loader2 size={20} className="animate-spin" /> Synthesizing…</>
                  ) : (
                    <><Wand2 size={20} /> Generate voice</>
                  )}
                </button>
                {result && (
                  <a href={result.src} download={result.downloadName} className="btn btn-ghost h-14 w-14 justify-center !px-0" title="Download MP3" aria-label="Download MP3">
                    <Download size={20} />
                  </a>
                )}
              </div>
              {result && (
                <div className="rounded-2xl border border-lime/20 bg-lime/[0.04] p-3 fade-up">
                  <p className="mb-1.5 flex items-center justify-between font-mono text-[0.62rem] uppercase tracking-[0.18em] text-lime">
                    Generation ready <span>{result.voiceName}</span>
                  </p>
                  <WaveformPlayer src={result.src} downloadName={result.downloadName} autoPlay height={56} />
                </div>
              )}
            </div>
          </div>

          {/* Recent generations */}
          {recent.length > 0 && (
            <div className="panel-2 p-3">
              <p className="px-1 text-[0.68rem] font-bold uppercase tracking-[0.2em] text-dim">Recent generations</p>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1 slim-scroll">
                {recent.map((item) => (
                  <a key={item.id} href={`/history`} title={item.text} className="w-44 shrink-0 rounded-xl border hairline bg-panel2 p-2.5 transition-colors hover:border-line2">
                    <p className="line-clamp-2 min-h-[2.4rem] text-[0.72rem] leading-snug text-cream/85">{truncate(item.text, 90)}</p>
                    <p className="mt-1.5 font-mono text-[0.6rem] text-dim">{item.voiceName} · {item.charCount} chars</p>
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ══════════ RIGHT — Voice library ══════════ */}
        <aside className="panel flex max-h-[72vh] flex-col p-4 sm:p-5 xl:max-h-none">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold tracking-tight">Choose a voice</h2>
            <span className="rounded-full border hairline bg-panel2 px-2.5 py-1 font-mono text-[0.62rem] text-muted">{filteredVoices.length} voices</span>
          </div>

          <div className="field mt-3 flex h-11 items-center gap-2 px-3">
            <Search size={16} className="shrink-0 text-dim" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search voices, accents, moods…"
              className="h-full w-full bg-transparent text-[0.88rem] outline-none placeholder:text-dim"
              aria-label="Search voices"
            />
            {query && <button onClick={() => setQuery("")} aria-label="Clear search" className="text-dim hover:text-cream"><Trash2 size={14} /></button>}
          </div>

          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 slim-scroll" role="tablist" aria-label="Filter by language">
            {LANGUAGE_FILTERS.map((f) => (
              <button key={f.code} role="tab" aria-selected={langFilter === f.code} onClick={() => setLangFilter(f.code)} className={`chip ${langFilter === f.code ? "active" : ""}`}>
                {f.code === "favorites" && <Heart size={11} fill={langFilter === f.code ? "currentColor" : "none"} />}
                {f.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex-1 overflow-y-auto pr-0.5 slim-scroll" style={{ minHeight: 200 }}>
            {voicesLoading ? (
              <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-[68px]" />)}</div>
            ) : filteredVoices.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <Search size={22} className="text-dim" />
                <p className="text-[0.85rem] text-muted">No voices match “{query}”.<br />Try a different accent or mood.</p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {filteredVoices.map((voice) => {
                  const active = voice.id === selectedId;
                  const isPlaying = previewingId === voice.id;
                  return (
                    <li key={voice.id}>
                      <div
                        role="radio"
                        aria-checked={active}
                        tabIndex={0}
                        onClick={() => setSelectedId(voice.id)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedId(voice.id); } }}
                        className={`group flex cursor-pointer items-center gap-2.5 rounded-2xl border p-2 transition-all duration-200 ${
                          active ? "border-lime/45 bg-lime/[0.06] shadow-[0_0_24px_-10px_rgba(0,0,0,0.12)]" : "border-transparent hover:border-line hover:bg-panel2"
                        }`}
                      >
                        <VoiceAvatar name={voice.name} hue={voice.hue} size={42} />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-[0.84rem] font-semibold leading-tight">
                            <span className="truncate">{voice.name}</span>
                            {voice.isNew && <span className="rounded bg-violet/20 px-1 py-0.5 text-[0.52rem] font-extrabold uppercase tracking-wider text-violet">New</span>}
                          </p>
                          <p className="mt-0.5 truncate text-[0.65rem] text-muted">{voice.accent} · {voice.category}</p>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleFavorite(voice); }}
                          aria-label={voice.favorite ? "Remove from favorites" : "Add to favorites"}
                          aria-pressed={voice.favorite}
                          className={`icon-btn h-8 w-8 shrink-0 border-transparent bg-transparent ${voice.favorite ? "text-lime" : "text-dim"} hover:!text-lime`}
                        >
                          <Heart size={16} fill={voice.favorite ? "currentColor" : "none"} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); playVoicePreview(voice.id, (m) => toast(m, "error")); }}
                          aria-label={isPlaying ? `Stop previewing ${voice.name}` : `Preview ${voice.name}`}
                          className="icon-btn h-9 w-9 shrink-0"
                        >
                          {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
                        </button>
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${active ? "border-lime bg-lime text-[#ffffff]" : "border-line2 text-transparent"}`}>
                          <Check size={12} strokeWidth={3.5} />
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </AppShell>
  );
}

function speakWithDevice(text: string, rate: number): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 2000));
    utterance.rate = Math.min(2, Math.max(0.5, rate));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
