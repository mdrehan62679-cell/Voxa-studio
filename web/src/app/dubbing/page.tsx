"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Languages, Link2, Loader2, Download, AlertTriangle, CheckCircle2, ArrowRight, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { toast } from "@/components/toast";
import { timeAgo } from "@/lib/format";
import { DUB_LANGUAGES, langName } from "@/lib/dubbing-langs";

type Job = {
  id: string; sourceUrl: string; sourceLang: string; detectedLang: string | null; targetLang: string;
  voiceGender: string; status: string; stage: string; progress: number; message: string | null;
  title: string | null; createdAt: string;
};

const STAGES: Record<string, string> = {
  queued: "Waiting for a free worker",
  downloading: "Downloading the video",
  extracting: "Extracting studio audio",
  separating: "Separating voice from music and effects",
  transcribing: "Detecting language and transcribing",
  translating: "Translating the script",
  synthesizing: "Generating the new voice",
  mixing: "Mixing and mastering audio",
  encoding: "Encoding the final video",
  done: "Finished",
  failed: "Failed",
};

export default function DubbingPage() {
  const [url, setUrl] = useState("");
  const [target, setTarget] = useState("hi");
  const [source, setSource] = useState("auto");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [busy, setBusy] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const jobsRef = useRef<Job[]>([]);
  jobsRef.current = jobs;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dubbing");
      const data = await res.json();
      setJobs(data.jobs ?? []);
    } catch { /* offline: keep what we have */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Poll every running job so progress stays live.
  useEffect(() => {
    const t = setInterval(async () => {
      const active = jobsRef.current.filter((j) => j.status === "running" || j.status === "queued");
      if (!active.length) return;
      const updated = await Promise.all(
        active.map((j) => fetch(`/api/dubbing/${j.id}`).then((r) => r.json()).then((d) => d.job as Job).catch(() => j)),
      );
      setJobs((prev) => prev.map((p) => updated.find((u) => u && u.id === p.id) ?? p));
    }, 4000);
    return () => clearInterval(t);
  }, []);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/dubbing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, targetLang: target, sourceLang: source, voiceGender: gender }),
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message ?? "Could not start dubbing.", "error"); await load(); return; }
      setJobs((prev) => [data.job, ...prev]);
      setUrl("");
      toast("Dubbing started. You can close this screen.", "success");
    } catch {
      toast("Could not reach the server.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl p-4 sm:p-6">
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.25em] text-muted">AI Dubbing</p>
        <h1 className="mt-2 text-3xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">Dub any video into another language.</h1>
        <p className="mt-3 max-w-2xl text-[0.95rem] text-muted">
          Paste a video link. Voxa detects the spoken language, separates the speech from the music, gives every speaker their own voice, and hands back the full video at its original resolution with the music kept under the dub.
        </p>

        <div className="panel mt-6 p-4 sm:p-6">
          <label className="text-[0.72rem] font-semibold uppercase tracking-widest text-dim" htmlFor="dub-url">Video link</label>
          <div className="field mt-2 flex h-12 items-center gap-2 px-3.5">
            <Link2 size={16} className="shrink-0 text-dim" />
            <input
              id="dub-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url"
              placeholder="https://www.youtube.com/watch?v=…"
              className="h-full w-full bg-transparent text-[0.92rem] outline-none placeholder:text-dim"
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-[0.72rem] font-semibold uppercase tracking-widest text-dim" htmlFor="dub-src">Original language</label>
              <select id="dub-src" value={source} onChange={(e) => setSource(e.target.value)} className="field mt-2 h-11 w-full px-3 text-[0.9rem]">
                <option value="auto">Auto-detect</option>
                {DUB_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[0.72rem] font-semibold uppercase tracking-widest text-dim" htmlFor="dub-tgt">Dub into</label>
              <select id="dub-tgt" value={target} onChange={(e) => setTarget(e.target.value)} className="field mt-2 h-11 w-full px-3 text-[0.9rem]">
                {DUB_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <span className="text-[0.72rem] font-semibold uppercase tracking-widest text-dim">Default voice</span>
              <div className="mt-2 flex gap-2">
                {(["male", "female"] as const).map((g) => (
                  <button key={g} onClick={() => setGender(g)} className={`chip h-11 flex-1 justify-center capitalize ${gender === g ? "active" : ""}`}>{g}</button>
                ))}
              </div>
            </div>
          </div>

          <button onClick={start} disabled={busy || !url.trim()} className="btn btn-primary mt-5 h-12 w-full justify-center px-6 text-[0.95rem]">
            {busy ? <Loader2 size={17} className="animate-spin" /> : <Languages size={17} />}
            {busy ? "Starting…" : "Start dubbing"}
            {!busy && <ArrowRight size={16} />}
          </button>
          <p className="mt-3 text-[0.72rem] leading-relaxed text-dim">
            Only dub videos you own or have permission to translate. Output keeps the source resolution (4K stays 4K, it is not upscaled) and is tagged as AI-dubbed.
          </p>
        </div>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">Your dubs</h2>
        <div className="mt-3 space-y-3">
          {jobs.length === 0 && <div className="panel-2 p-6 text-center text-[0.88rem] text-muted">No dubs yet. Paste a link above to start.</div>}
          {jobs.map((j) => {
            const running = j.status === "running" || j.status === "queued";
            return (
              <div key={j.id} className="panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[0.92rem] font-semibold">{j.title || j.sourceUrl}</p>
                    <p className="mt-0.5 text-[0.75rem] text-muted">
                      {j.sourceLang === "auto" ? (j.detectedLang ? `${langName(j.detectedLang)} (detected)` : "Auto-detect") : langName(j.sourceLang)}
                      {" → "}{langName(j.targetLang)} · {j.voiceGender} voice · {timeAgo(j.createdAt)}
                    </p>
                  </div>
                  {j.status === "done" && <CheckCircle2 size={20} className="shrink-0 text-cyan" />}
                  {j.status === "failed" && <AlertTriangle size={20} className="shrink-0 text-red-500" />}
                  {running && <Loader2 size={18} className="shrink-0 animate-spin text-muted" />}
                </div>

                {running && (
                  <>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel3">
                      <div className="h-full rounded-full bg-lime transition-all duration-700" style={{ width: `${Math.max(3, j.progress)}%` }} />
                    </div>
                    <p className="mt-2 text-[0.75rem] text-muted">{STAGES[j.stage] ?? j.stage} · {j.progress}%</p>
                  </>
                )}
                {j.status === "failed" && <p className="mt-2 text-[0.8rem] text-red-600">{j.message ?? "Something went wrong."}</p>}
                {j.status === "done" && (
                  <div className="mt-3 space-y-3">
                    <video controls preload="metadata" className="w-full rounded-xl bg-black" src={`/api/dubbing/${j.id}/download`} />
                    <a href={`/api/dubbing/${j.id}/download`} className="btn btn-primary h-10 px-5 text-[0.85rem]"><Download size={15} /> Download video</a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-6 flex items-center gap-2 text-[0.72rem] text-dim"><Sparkles size={13} /> Speed depends on your worker: a GPU worker finishes long videos far faster than a CPU one.</div>
      </div>
    </AppShell>
  );
}
