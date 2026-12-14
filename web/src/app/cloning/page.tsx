"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Fingerprint, Waves, Loader2, Save, Trash2, ScanLine, AudioWaveform, Mountain, Wind,
  Bot, Cpu, Radio, Phone, Orbit, Sparkles, MicVocal, Wand2, Info,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SampleRecorder, type VoiceSample } from "@/components/SampleRecorder";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { VoiceAvatar } from "@/components/VoiceAvatar";
import { toast } from "@/components/toast";
import { analyzePitch, type PitchAnalysis } from "@/lib/pitch";
import { applyVoiceEffect, VOICE_EFFECTS, type VoiceEffectId } from "@/lib/dsp";
import { audioBufferToWav } from "@/lib/wav";
import { pitchToNote, timeAgo, formatTime } from "@/lib/format";

const EFFECT_ICONS: Record<VoiceEffectId, typeof Waves> = {
  deep: Waves, giant: Mountain, helium: Wind, robot: Bot,
  cyborg: Cpu, radio: Radio, telephone: Phone, cavern: Orbit,
};

const ACCENTS = ["American", "British", "Australian", "Canadian", "Indian", "Irish", "Spanish", "French", "German", "Japanese", "Chinese", "Brazilian"];

type CloneRow = {
  id: string; name: string; description: string; gender: string; accent: string;
  baseEdgeVoice: string; avgPitch: number; pitchRange: number; sampleDuration: number; createdAt: string;
};

export default function CloningPage() {
  const [tab, setTab] = useState<"clone" | "speech">("clone");

  /* ── Voice clone state ── */
  const [recorderKey, setRecorderKey] = useState(0);
  const [sample, setSample] = useState<VoiceSample | null>(null);
  const [analysis, setAnalysis] = useState<PitchAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"Female" | "Male">("Female");
  const [accent, setAccent] = useState("American");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [clones, setClones] = useState<CloneRow[]>([]);
  const [speakTarget, setSpeakTarget] = useState<string | null>(null);
  const [speakText, setSpeakText] = useState("Hello — I am your voice, rebuilt by Voxa. Ask me anything.");
  const [speaking, setSpeaking] = useState(false);
  const [cloneAudio, setCloneAudio] = useState<Record<string, { src: string; name: string }>>({});

  /* ── Speech-to-speech state ── */
  const [changerKey, setChangerKey] = useState(0);
  const [changerSample, setChangerSample] = useState<VoiceSample | null>(null);
  const [effect, setEffect] = useState<VoiceEffectId>("deep");
  const [transforming, setTransforming] = useState(false);
  const [transformed, setTransformed] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/clones").then((r) => r.json()).then((d) => setClones(d.clones ?? [])).catch(() => undefined);
  }, []);

  /* Pitch analysis runs automatically when a sample arrives */
  useEffect(() => {
    if (!sample?.buffer) { setAnalysis(null); return; }
    setAnalyzing(true);
    const t = window.setTimeout(() => {
      try { setAnalysis(analyzePitch(sample.buffer!)); }
      catch { setAnalysis(null); }
      finally { setAnalyzing(false); }
    }, 60);
    return () => window.clearTimeout(t);
  }, [sample]);

  const saveClone = async () => {
    const clean = name.trim();
    if (!clean) { toast("Give your clone a name first.", "error"); return; }
    if (!sample) { toast("Record or upload a sample first.", "error"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/clones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: clean, description, gender, accent,
          avgPitch: analysis?.avgPitch ?? (gender === "Male" ? 118 : 214),
          pitchRange: analysis?.pitchRange ?? 90,
          sampleDuration: sample.duration,
        }),
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message ?? "Could not save the clone.", "error"); return; }
      setClones((prev) => [data.clone, ...prev]);
      setName(""); setDescription(""); setSample(null); setAnalysis(null);
      setRecorderKey((k) => k + 1);
      toast(`“${clean}” is alive. Speak to it below.`, "success");
    } catch {
      toast("Could not save the clone. Is the database reachable?", "error");
    } finally {
      setSaving(false);
    }
  };

  const speakWithClone = async (clone: CloneRow) => {
    const text = speakText.trim();
    if (!text || speaking) return;
    setSpeaking(true);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, cloneId: clone.id, format: "json", source: "clone" }),
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message ?? "Clone synthesis failed.", "error"); return; }
      setCloneAudio((prev) => ({ ...prev, [clone.id]: { src: `data:audio/mpeg;base64,${data.audioBase64}`, name: `${clone.name}-clone.mp3` } }));
    } catch {
      toast("Clone synthesis failed — network unreachable.", "error");
    } finally {
      setSpeaking(false);
    }
  };

  const deleteClone = async (id: string) => {
    setClones((prev) => prev.filter((c) => c.id !== id));
    try { await fetch(`/api/clones/${id}`, { method: "DELETE" }); toast("Clone deleted.", "info"); }
    catch { toast("Could not delete clone.", "error"); }
  };

  const transform = useCallback(async () => {
    if (!changerSample?.buffer || transforming) return;
    setTransforming(true);
    setTransformed(null);
    try {
      const rendered = await applyVoiceEffect(changerSample.buffer, effect);
      const wav = audioBufferToWav(rendered);
      const url = URL.createObjectURL(wav);
      setTransformed(url);
      toast("Voice transformed — press play.", "success");
    } catch (err) {
      console.error(err);
      toast("Transform failed. Try a shorter or MP3 sample.", "error");
    } finally {
      setTransforming(false);
    }
  }, [changerSample, transforming, effect]);

  const cloneHue = useMemo(() => (name: string) => {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }, []);

  const activeEffect = VOICE_EFFECTS.find((e) => e.id === effect)!;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        {/* Header */}
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.25em] text-lime">Voice Lab</p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">
          Become someone <span className="italic text-muted">else entirely.</span>
        </h1>

        {/* Tabs */}
        <div className="mt-6 inline-flex rounded-2xl border hairline bg-panel2 p-1" role="tablist" aria-label="Voice lab mode">
          {[
            { id: "clone" as const, label: "Instant Voice Clone", icon: Fingerprint },
            { id: "speech" as const, label: "Speech to Speech", icon: Waves },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`flex h-11 items-center gap-2 rounded-xl px-4 text-[0.85rem] font-semibold transition-all sm:px-6 ${tab === id ? "bg-lime text-[#ffffff] shadow" : "text-muted hover:text-cream"}`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {/* ════════════ TAB 1 — INSTANT VOICE CLONE ════════════ */}
        <section className={tab === "clone" ? "" : "hidden"} role="tabpanel">
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            {/* Step 1: capture */}
            <div className="panel p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime font-display text-sm font-bold text-[#ffffff]">1</span>
                <h2 className="font-semibold">Capture a voice sample</h2>
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] leading-snug text-muted"><Info size={13} className="mt-0.5 shrink-0 text-dim" /> Five to thirty seconds of clean speech. We measure its fundamental pitch and match a neural voice to your register.</p>
              <div className="mt-4">
                <SampleRecorder key={recorderKey} onSampleReady={setSample} accent="lime" />
              </div>

              {/* Live analysis readout */}
              {(sample || analyzing) && (
                <div className="mt-4 rounded-2xl border hairline bg-panel2 p-3.5">
                  <p className="flex items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-[0.2em] text-dim"><ScanLine size={12} /> Pitch fingerprint</p>
                  {analyzing ? (
                    <div className="mt-3 flex items-center gap-2 text-[0.8rem] text-muted"><Loader2 size={15} className="animate-spin" /> Analyzing fundamental frequency…</div>
                  ) : analysis ? (
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      {[
                        [`${analysis.avgPitch} Hz`, `Median pitch · ${pitchToNote(analysis.avgPitch)}`],
                        [`${analysis.lowPitch}–${analysis.highPitch} Hz`, "Expressive range"],
                        [`±${Math.round(analysis.pitchRange / 2)} Hz`, "Pitch variation"],
                      ].map(([value, caption]) => (
                        <div key={caption as string} className="rounded-xl bg-panel3 px-2 py-2.5">
                          <p className="font-mono text-[0.82rem] font-semibold text-lime">{value}</p>
                          <p className="mt-0.5 text-[0.56rem] leading-tight text-muted">{caption}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-[0.78rem] text-muted">Analysis unavailable for this file — your clone will still work with default settings.</p>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: profile + save */}
            <div className="panel p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime font-display text-sm font-bold text-[#ffffff]">2</span>
                <h2 className="font-semibold">Name &amp; create your clone</h2>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <label htmlFor="clone-name" className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">Clone name</label>
                  <input id="clone-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. “Studio Morgan”, “Narrator — Me”…" maxLength={60} className="field h-12 w-full px-4 text-[0.92rem] outline-none" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">Voice type</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["Female", "Male"] as const).map((g) => (
                        <button key={g} onClick={() => setGender(g)} aria-pressed={gender === g} className={`h-11 rounded-xl border text-[0.85rem] font-semibold transition-all ${gender === g ? "border-lime bg-lime text-[#ffffff]" : "border-line2 bg-panel2 text-muted hover:text-cream"}`}>{g}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="clone-accent" className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">Accent family</label>
                    <select id="clone-accent" value={accent} onChange={(e) => setAccent(e.target.value)} className="field h-11 w-full bg-panel2 px-3 text-[0.9rem] outline-none">
                      {ACCENTS.map((a) => <option key={a} value={a} className="bg-panel2">{a}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="clone-desc" className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">Notes <span className="normal-case text-dim">(optional)</span></label>
                  <input id="clone-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Warm and low — for my audiobook project…" maxLength={200} className="field h-11 w-full px-4 text-[0.85rem] outline-none" />
                </div>
                <button onClick={saveClone} disabled={saving || !sample || !name.trim()} className="btn btn-primary h-13 w-full justify-center py-4 text-[0.95rem] font-bold">
                  {saving ? <><Loader2 size={18} className="animate-spin" /> Forging your voice…</> : <><Save size={18} /> Create instant clone</>}
                </button>
                <p className="text-[0.65rem] leading-snug text-dim">Clones use pitch-matched neural synthesis — your sample&rsquo;s fundamental frequency steers the output. Use only voices you have rights to.</p>
              </div>
            </div>
          </div>

          {/* Your clones */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold tracking-tight">Your cloned voices <span className="ml-1 font-mono text-sm text-lime">{clones.length}</span></h2>
              {clones.length === 0 && <p className="text-[0.75rem] text-muted">Nothing here yet — create your first above.</p>}
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {clones.map((clone) => {
                const hue = cloneHue(clone.name);
                const audio = cloneAudio[clone.id];
                const open = speakTarget === clone.id;
                return (
                  <article key={clone.id} className="panel-2 p-4">
                    <div className="flex items-start gap-3">
                      <VoiceAvatar name={clone.name} hue={hue} size={48} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.92rem] font-semibold">{clone.name}</p>
                        <p className="mt-0.5 font-mono text-[0.6rem] text-muted">{Math.round(clone.avgPitch)} Hz · {pitchToNote(clone.avgPitch)} · {clone.gender} · {clone.accent}{clone.sampleDuration > 0 ? ` · ${formatTime(clone.sampleDuration)} sample` : ""}</p>
                        {clone.description && <p className="mt-1 line-clamp-1 text-[0.72rem] text-muted">{clone.description}</p>}
                        <p className="mt-1 text-[0.58rem] uppercase tracking-widest text-dim">Created {timeAgo(clone.createdAt)}</p>
                      </div>
                      <button onClick={() => deleteClone(clone.id)} className="icon-btn h-8 w-8 hover:!border-red-400/40 hover:!text-red-300" aria-label={`Delete ${clone.name}`}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <button onClick={() => setSpeakTarget(open ? null : clone.id)} className="btn btn-dark mt-3 h-9 w-full justify-center text-[0.78rem] font-semibold">
                      <MicVocal size={14} /> {open ? "Close" : "Speak with this clone"}
                    </button>
                    {open && (
                      <div className="mt-3 fade-up">
                        <textarea value={speakText} onChange={(e) => setSpeakText(e.target.value)} rows={2} className="field w-full resize-none p-3 text-[0.85rem] outline-none" aria-label="Text for the clone to speak" />
                        <button onClick={() => speakWithClone(clone)} disabled={speaking || !speakText.trim()} className="btn btn-primary mt-2 h-10 w-full justify-center text-[0.8rem]">
                          {speaking ? <><Loader2 size={15} className="animate-spin" /> Synthesizing…</> : <><Wand2 size={15} /> Generate with {clone.name}</>}
                        </button>
                        {audio && <WaveformPlayer src={audio.src} downloadName={audio.name} autoPlay height={48} className="mt-3" />}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ════════════ TAB 2 — SPEECH TO SPEECH ════════════ */}
        <section className={tab === "speech" ? "" : "hidden"} role="tabpanel">
          <div className="panel mt-6 p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet font-display text-sm font-bold text-[#ffffff]">1</span>
              <h2 className="font-semibold">Feed it any voice</h2>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] leading-snug text-muted"><Info size={13} className="mt-0.5 shrink-0 text-dim" /> Record or upload raw speech. Voxa re-renders it through your chosen signal chain — 100% on your device, no upload required.</p>
            <div className="mt-4">
              <SampleRecorder key={changerKey} onSampleReady={(s) => { setChangerSample(s); setTransformed(null); }} accent="violet" />
            </div>

            <div className="mt-6 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet font-display text-sm font-bold text-[#ffffff]">2</span>
              <h2 className="font-semibold">Pick a transformation</h2>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {VOICE_EFFECTS.map((fx) => {
                const Icon = EFFECT_ICONS[fx.id];
                const active = fx.id === effect;
                return (
                  <button
                    key={fx.id}
                    onClick={() => setEffect(fx.id)}
                    aria-pressed={active}
                    className={`group flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-4 text-center transition-all ${
                      active ? "border-violet/50 bg-violet/[0.12] shadow-[0_0_30px_-10px_rgba(109,91,208,0.25)]" : "border-line bg-panel2 hover:border-violet/30"
                    }`}
                  >
                    <Icon size={22} strokeWidth={1.7} className={active ? "text-violet" : "text-muted group-hover:text-violet/80"} />
                    <span className="text-[0.76rem] font-semibold leading-tight">{fx.name}</span>
                    <span className="text-[0.56rem] leading-tight text-dim">{fx.tagline}</span>
                  </button>
                );
              })}
            </div>

            <button onClick={transform} disabled={!changerSample?.buffer || transforming} className="btn mt-5 h-13 w-full justify-center bg-violet py-4 text-[0.95rem] font-bold text-[#ffffff] transition-all hover:bg-[#555555] disabled:opacity-40">
              {transforming ? <><Loader2 size={18} className="animate-spin" /> Rendering signal chain…</> : <><Wand2 size={18} /> Transform voice — {activeEffect.name}</>}
            </button>
            {!changerSample?.buffer && changerSample && (
              <p className="mt-2 text-center text-[0.7rem] text-amber-400/90">This file can&rsquo;t be decoded on your device — try MP3 or WAV.</p>
            )}

            {transformed && (
              <div className="mt-4 rounded-2xl border border-violet/30 bg-violet/[0.06] p-4 fade-up">
                <p className="mb-2 flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-violet"><Sparkles size={12} /> Transformed · {activeEffect.name}</p>
                <WaveformPlayer src={transformed} downloadName={`voxa-${activeEffect.id}.wav`} autoPlay height={56} />
                <div className="mt-2 flex justify-end">
                  <button onClick={() => { setTransformed(null); setChangerSample(null); setChangerKey((k) => k + 1); }} className="text-[0.72rem] font-semibold text-muted transition-colors hover:text-cream">Start over →</button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Footer note */}
        <div className="mt-8 flex items-start gap-2 rounded-2xl border hairline bg-panel2/60 p-4 text-[0.7rem] leading-relaxed text-muted">
          <AudioWaveform size={16} className="mt-0.5 shrink-0 text-lime" />
          <p><span className="font-semibold text-cream">Consent first.</span> Voxa clones voices for people who own them — you, your characters, actors you&rsquo;ve licensed. Cloning someone without permission isn&rsquo;t creativity, it&rsquo;s theft. Our watermark-free output keeps you honest; the responsibility is yours.</p>
        </div>
      </div>
    </AppShell>
  );
}
