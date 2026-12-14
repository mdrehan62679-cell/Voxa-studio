"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  History, Search, Trash2, AudioLines, Fingerprint, KeyRound, ArrowRight, Loader2, Trash,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { toast } from "@/components/toast";
import { timeAgo, truncate, formatNumber } from "@/lib/format";

type GenerationRow = {
  id: string;
  text: string;
  voiceId: string | null;
  voiceName: string;
  source: string;
  charCount: number;
  createdAt: string;
};

const SOURCE_META: Record<string, { label: string; icon: typeof AudioLines; classes: string }> = {
  studio: { label: "Studio", icon: AudioLines, classes: "text-lime border-lime/30 bg-lime/10" },
  clone: { label: "Clone", icon: Fingerprint, classes: "text-violet border-violet/30 bg-violet/10" },
  api: { label: "API", icon: KeyRound, classes: "text-cyan border-cyan/30 bg-cyan/10" },
};

export default function HistoryPage() {
  const [rows, setRows] = useState<GenerationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "studio" | "clone" | "api">("all");

  useEffect(() => {
    fetch("/api/generations")
      .then((r) => r.json())
      .then((data) => setRows(data.generations ?? []))
      .catch(() => toast("Could not load your history.", "error"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = rows;
    if (sourceFilter !== "all") list = list.filter((r) => r.source === sourceFilter);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((r) => `${r.text} ${r.voiceName}`.toLowerCase().includes(q));
    return list;
  }, [rows, query, sourceFilter]);

  const totalChars = useMemo(() => rows.reduce((acc, r) => acc + r.charCount, 0), [rows]);

  const remove = async (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    try {
      await fetch(`/api/generations/${id}`, { method: "DELETE" });
    } catch {
      toast("Could not delete that generation.", "error");
    }
  };

  const clearAll = async () => {
    const snapshot = rows;
    setRows([]);
    try {
      await Promise.all(snapshot.map((r) => fetch(`/api/generations/${r.id}`, { method: "DELETE" })));
      toast("History cleared.", "info");
    } catch {
      toast("Some items could not be deleted.", "error");
      setRows(snapshot);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.25em] text-lime">The archive</p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">Every word,<br /><span className="italic text-muted">on record.</span></h1>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border hairline bg-panel2 px-5 py-3">
            <div className="text-center"><p className="font-display text-xl font-semibold text-lime">{rows.length}</p><p className="text-[0.58rem] uppercase tracking-widest text-dim">Takes</p></div>
            <span className="h-8 w-px bg-line" />
            <div className="text-center"><p className="font-display text-xl font-semibold text-lime">{formatNumber(totalChars)}</p><p className="text-[0.58rem] uppercase tracking-widest text-dim">Characters</p></div>
            <span className="h-8 w-px bg-line" />
            <div className="text-center"><p className="font-display text-xl font-semibold text-lime">∞</p><p className="text-[0.58rem] uppercase tracking-widest text-dim">Limit</p></div>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="field flex h-11 flex-1 items-center gap-2 px-3.5">
            <Search size={16} className="shrink-0 text-dim" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your generations…" className="h-full w-full bg-transparent text-[0.9rem] outline-none placeholder:text-dim" aria-label="Search generations" />
          </div>
          <div className="flex items-center gap-1.5">
            {(["all", "studio", "clone", "api"] as const).map((s) => (
              <button key={s} onClick={() => setSourceFilter(s)} className={`chip capitalize ${sourceFilter === s ? "active" : ""}`}>{s === "all" ? "All" : SOURCE_META[s].label}</button>
            ))}
            {rows.length > 0 && (
              <button onClick={clearAll} className="icon-btn h-9 w-9 hover:!border-red-400/40 hover:!text-red-300" title="Delete all" aria-label="Delete all generations">
                <Trash size={15} />
              </button>
            )}
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="mt-6 space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-32" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="mt-16 flex flex-col items-center gap-4 text-center">
            <History size={34} className="text-dim" strokeWidth={1.5} />
            <p className="font-display text-2xl">{rows.length === 0 ? "A blank archive — for now." : "No matches."}</p>
            <p className="max-w-sm text-[0.88rem] text-muted">{rows.length === 0 ? "Generate your first voice in the Studio and it will appear here, replayable forever." : "Try a different search or filter."}</p>
            {rows.length === 0 && (
              <Link href="/studio" className="btn btn-primary mt-1 h-12 px-6">Open the Studio <ArrowRight size={16} /></Link>
            )}
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {filtered.map((row) => {
              const meta = SOURCE_META[row.source] ?? SOURCE_META.studio;
              const Icon = meta.icon;
              return (
                <li key={row.id} className="panel group p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider ${meta.classes}`}>
                        <Icon size={11} /> {meta.label}
                      </span>
                      <span className="truncate font-mono text-[0.68rem] text-muted">{row.voiceName}</span>
                      <span className="hidden font-mono text-[0.62rem] text-dim sm:inline">· {row.charCount} chars · {timeAgo(row.createdAt)}</span>
                    </div>
                    <button onClick={() => remove(row.id)} className="icon-btn h-8 w-8 opacity-60 transition-opacity hover:!border-red-400/40 hover:!text-red-300 group-hover:opacity-100" aria-label="Delete generation">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <p className="mt-2.5 line-clamp-2 text-[0.85rem] leading-relaxed text-cream/90">“{truncate(row.text, 240)}”</p>
                  <WaveformPlayer src={`/api/generations/${row.id}/audio`} downloadName={`voxa-${row.voiceName.toLowerCase().replace(/\s+/g, "-")}-${row.id.slice(0, 8)}.mp3`} height={44} className="mt-3" />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
