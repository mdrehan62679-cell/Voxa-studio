"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Play, Download, MessagesSquare } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { toast } from "@/components/toast";

type VoiceRow = { id: string; name: string; language: string };

const SAMPLE = `Ultron: Good morning, Boss. All systems are online.
Jarvis: Shall I begin the daily briefing?
Ultron: Yes. Keep it short.`;

/** ElevenLabs-style "Text to Dialogue": one script, several speakers, one downloadable file. */
export default function DialoguePage() {
  const [script, setScript] = useState(SAMPLE);
  const [voices, setVoices] = useState<VoiceRow[]>([]);
  const [map, setMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/voices").then((r) => r.json()).then((d) => setVoices(d.voices ?? [])).catch(() => {});
  }, []);

  const lines = useMemo(
    () =>
      script.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const m = l.match(/^([^:：]{1,30})[:：]\s*(.+)$/);
        return m ? { speaker: m[1].trim(), text: m[2].trim() } : { speaker: "Narrator", text: l };
      }),
    [script],
  );
  const speakers = useMemo(() => Array.from(new Set(lines.map((l) => l.speaker))), [lines]);

  const voiceFor = (s: string) => map[s] || voices.find((v) => v.name.toLowerCase().startsWith(s.toLowerCase()))?.id || voices[0]?.id;

  const generate = async () => {
    if (busy || !lines.length) return;
    setBusy(true);
    setAudioUrl(null);
    try {
      const parts: Blob[] = [];
      for (const line of lines) {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: line.text, voiceId: voiceFor(line.speaker) }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message ?? "Generation failed");
        parts.push(await res.blob());
      }
      setAudioUrl(URL.createObjectURL(new Blob(parts, { type: "audio/mpeg" })));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Generation failed", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl p-4 sm:p-6">
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.25em] text-muted">Dialogue</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">Multi-voice scripts.</h1>
        <p className="mt-3 text-[0.95rem] text-muted">Write lines as <code className="font-mono">Name: text</code>. Assign a voice to each speaker and get one audio file.</p>

        <textarea value={script} onChange={(e) => setScript(e.target.value)} rows={8} className="field mt-5 w-full resize-y p-4 text-[0.92rem] leading-relaxed" aria-label="Dialogue script" />

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {speakers.map((s) => (
            <div key={s} className="panel-2 flex items-center gap-3 p-3">
              <span className="min-w-[80px] truncate text-[0.85rem] font-semibold">{s}</span>
              <select value={voiceFor(s) ?? ""} onChange={(e) => setMap((m) => ({ ...m, [s]: e.target.value }))} className="field h-10 w-full px-2 text-[0.85rem]">
                {voices.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.language}</option>)}
              </select>
            </div>
          ))}
        </div>

        <button onClick={generate} disabled={busy || !lines.length} className="btn btn-primary mt-5 h-12 px-6 text-[0.95rem]">
          {busy ? <Loader2 size={17} className="animate-spin" /> : <MessagesSquare size={17} />}
          {busy ? "Generating…" : "Generate dialogue"}
        </button>

        {audioUrl && (
          <div className="panel mt-5 p-4">
            <audio controls src={audioUrl} className="w-full" />
            <a href={audioUrl} download="dialogue.mp3" className="btn btn-dark mt-3 h-10 px-4 text-[0.85rem]"><Download size={15} /> Download MP3</a>
          </div>
        )}
        <p className="mt-4 flex items-center gap-1.5 text-[0.72rem] text-dim"><Play size={12} /> Lines are generated one after another, so long scripts take a little while.</p>
      </div>
    </AppShell>
  );
}
