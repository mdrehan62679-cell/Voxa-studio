"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyRound, Copy, Check, Trash2, Loader2, Terminal, FileCode2, FileJson, Plus,
  ShieldCheck, Zap, Infinity as InfinityIcon, ListMusic, Play, Sparkles, ChevronRight,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { toast } from "@/components/toast";
import { timeAgo, formatNumber } from "@/lib/format";

type KeyRow = { id: string; name: string; masked: string; requests: number; chars: number; lastUsedAt: string | null; createdAt: string };
type Stats = { voices: number; generations: number; characters: number; apiKeys: number; apiRequests: number; clones: number };
type DocTab = "curl" | "js" | "python";

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [docTab, setDocTab] = useState<DocTab>("curl");
  const [testing, setTesting] = useState(false);
  const [liveAudio, setLiveAudio] = useState<string | null>(null);

  const origin = useMemo(() => (typeof window !== "undefined" ? window.location.origin : "https://voxa.app"), []);

  useEffect(() => {
    Promise.all([
      fetch("/api/keys").then((r) => r.json()).catch(() => ({ keys: [] })),
      fetch("/api/stats").then((r) => r.json()).catch(() => null),
    ]).then(([k, s]) => {
      setKeys(k.keys ?? []);
      setStats(s);
    }).finally(() => setLoading(false));
  }, []);

  const createKey = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || "My API key" }),
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message ?? "Could not create the key.", "error"); return; }
      setFreshKey(data.key);
      setName("");
      setKeys((prev) => [{ id: data.id, name: data.name, masked: data.masked, requests: 0, chars: 0, lastUsedAt: null, createdAt: data.createdAt }, ...prev]);
      setStats((s) => (s ? { ...s, apiKeys: s.apiKeys + 1 } : s));
      toast("Key created — copy it now, it won't be shown again.", "success");
    } catch {
      toast("Could not create the key. Is the database reachable?", "error");
    } finally {
      setCreating(false);
    }
  };

  const deleteKey = async (id: string) => {
    const snapshot = keys;
    setKeys((prev) => prev.filter((k) => k.id !== id));
    try {
      await fetch(`/api/keys/${id}`, { method: "DELETE" });
      toast("Key revoked.", "info");
    } catch {
      setKeys(snapshot);
      toast("Could not revoke the key.", "error");
    }
  };

  const copy = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      toast("Clipboard access denied by the browser.", "error");
    }
  }, []);

  const liveTest = async () => {
    if (testing) return;
    setTesting(true);
    setLiveAudio(null);
    try {
      const keyToUse = freshKey ?? undefined;
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(keyToUse ? { "x-api-key": keyToUse } : {}),
        },
        body: JSON.stringify({ text: "Hello — your Voxa key is live. Every voice, zero limits, completely free.", voiceId: "en-US-AriaNeural", format: "json" }),
      });
      const data = await res.json();
      if (!res.ok) { toast(data.message ?? "Test call failed.", "error"); return; }
      setLiveAudio(`data:audio/mpeg;base64,${data.audioBase64}`);
      setStats((s) => (s ? { ...s, apiRequests: s.apiRequests + 1 } : s));
      toast("Live test passed — 200 OK.", "success");
    } catch {
      toast("Live test failed — check the server logs.", "error");
    } finally {
      setTesting(false);
    }
  };

  const codeSamples: Record<DocTab, string> = {
    curl: `curl -X POST ${origin}/api/tts \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${freshKey ?? "vx_live_YOUR_KEY"}" \\
  -d '{"text": "Hello from Voxa — free forever.", "voiceId": "en-US-AriaNeural"}' \\
  --output voice.mp3`,
    js: `const res = await fetch("${origin}/api/tts", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": process.env.VOXA_API_KEY, // ${freshKey ? "your new key" : "vx_live_YOUR_KEY"}
  },
  body: JSON.stringify({
    text: "Hello from Voxa — free forever.",
    voiceId: "en-US-AriaNeural",
  }),
});
const audio = Buffer.from(await res.arrayBuffer());
await fs.writeFile("voice.mp3", audio);`,
    python: `import requests

r = requests.post(
    "${origin}/api/tts",
    headers={"x-api-key": "${freshKey ?? "vx_live_YOUR_KEY"}"},
    json={"text": "Hello from Voxa — free forever.",
          "voiceId": "en-US-AriaNeural"},
)
r.raise_for_status()
open("voice.mp3", "wb").write(r.content)`,
  };

  const docIcons = { curl: Terminal, js: FileCode2, python: FileJson } as const;

  return (
    <AppShell>
      <div className="p-4 sm:p-6">
        {/* Header */}
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.25em] text-lime">Developer API</p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">One key.<br /><span className="italic text-muted">Every voice. No limits.</span></h1>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[0.7rem] font-semibold text-lime">
          {["No rate limits — ever", "5,000 chars / request", "All 60+ voices", "Unlimited keys", "Commercial use OK"].map((t) => (
            <span key={t} className="flex items-center gap-1.5 rounded-full border border-lime/25 bg-lime/[0.07] px-3 py-1.5"><ShieldCheck size={12} />{t}</span>
          ))}
        </div>

        <div className="mt-6 grid gap-5 xl:grid-cols-[1.05fr_1fr]">
          {/* ══════════ LEFT — Keys & usage ══════════ */}
          <div className="space-y-5">
            {/* Usage stats */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "API requests", value: stats ? formatNumber(stats.apiRequests) : "—", icon: Zap },
                { label: "Chars served", value: stats ? formatNumber(stats.characters) : "—", icon: ListMusic },
                { label: "Active keys", value: stats ? String(stats.apiKeys) : "—", icon: KeyRound },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="panel-2 flex flex-col items-center gap-1 p-4 text-center">
                  <Icon size={15} className="text-lime" />
                  <p className="font-display text-2xl font-semibold">{value}</p>
                  <p className="text-[0.58rem] font-semibold uppercase tracking-[0.18em] text-dim">{label}</p>
                </div>
              ))}
            </div>

            {/* Create key */}
            <div className="panel p-5">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Plus size={18} className="text-lime" /> Create a free API key</h2>
              <div className="mt-3 flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createKey()}
                  placeholder="Name it — e.g. “Podcast pipeline”"
                  maxLength={80}
                  className="field h-12 flex-1 px-4 text-[0.9rem] outline-none"
                  aria-label="Key name"
                />
                <button onClick={createKey} disabled={creating} className="btn btn-primary h-12 px-5 text-[0.88rem] font-bold">
                  {creating ? <Loader2 size={17} className="animate-spin" /> : <KeyRound size={17} />} <span className="hidden sm:inline">Generate key</span>
                </button>
              </div>

              {/* Fresh key reveal — shown once */}
              {freshKey && (
                <div className="mt-3 fade-up rounded-2xl border border-lime/40 bg-lime/[0.07] p-4">
                  <p className="flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-lime"><Sparkles size={12} /> Your key — copy it now, it won&rsquo;t be shown again</p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-xl border border-lime/25 bg-black/50 px-3 py-2.5 font-mono text-[0.75rem] text-lime">{freshKey}</code>
                    <button onClick={() => copy(freshKey, "fresh")} className="icon-btn h-10 w-10 shrink-0" aria-label="Copy API key">
                      {copied === "fresh" ? <Check size={16} className="text-lime" /> : <Copy size={16} />}
                    </button>
                  </div>
                </div>
              )}

              {/* Key list */}
              <div className="mt-4">
                {loading ? (
                  <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="skeleton h-16" />)}</div>
                ) : keys.length === 0 ? (
                  <p className="rounded-xl border border-dashed hairline px-4 py-6 text-center text-[0.82rem] text-muted">No keys yet. Your first one is free, unlimited and takes two seconds.</p>
                ) : (
                  <ul className="divide-y divide-line overflow-hidden rounded-2xl border hairline">
                    {keys.map((key) => (
                      <li key={key.id} className="flex items-center gap-3 bg-panel2 px-4 py-3">
                        <KeyRound size={16} className="shrink-0 text-lime" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.82rem] font-semibold">{key.name}</p>
                          <p className="mt-0.5 truncate font-mono text-[0.62rem] text-muted">{key.masked}</p>
                          <p className="mt-0.5 font-mono text-[0.55rem] text-dim">{formatNumber(key.requests)} requests · {formatNumber(key.chars)} chars{key.lastUsedAt ? ` · used ${timeAgo(key.lastUsedAt)}` : " · never used"} · created {timeAgo(key.createdAt)}</p>
                        </div>
                        <button onClick={() => deleteKey(key.id)} className="icon-btn h-9 w-9 shrink-0 hover:!border-red-400/40 hover:!text-red-300" aria-label={`Revoke ${key.name}`}>
                          <Trash2 size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Live test */}
            <div className="panel p-5">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Zap size={17} className="text-lime" /> Fire a live test call</h2>
              <p className="mt-1 text-[0.78rem] text-muted">Hits <code className="rounded bg-panel3 px-1.5 py-0.5 font-mono text-[0.7rem] text-cyan">POST /api/tts</code> with {freshKey ? "your new key" : "no key — it works either way"}, right from this page.</p>
              <button onClick={liveTest} disabled={testing} className="btn btn-dark mt-3 h-11 w-full justify-center text-[0.85rem]">
                {testing ? <><Loader2 size={16} className="animate-spin" /> Calling {origin}/api/tts…</> : <><Play size={16} fill="currentColor" /> Run test call</>}
              </button>
              {liveAudio && <WaveformPlayer src={liveAudio} downloadName="voxa-api-test.mp3" autoPlay height={48} className="mt-3" />}
            </div>
          </div>

          {/* ══════════ RIGHT — Docs ══════════ */}
          <div className="panel h-fit p-5 xl:sticky xl:top-6" id="quickstart">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Terminal size={17} className="text-lime" /> Quickstart</h2>
              <div className="flex gap-1 rounded-xl border hairline bg-panel2 p-1" role="tablist" aria-label="Language">
                {(Object.keys(codeSamples) as DocTab[]).map((tab) => {
                  const Icon = docIcons[tab];
                  return (
                    <button key={tab} role="tab" aria-selected={docTab === tab} onClick={() => setDocTab(tab)} className={`flex h-8 items-center gap-1.5 rounded-lg px-3 font-mono text-[0.68rem] font-semibold transition-all ${docTab === tab ? "bg-lime text-[#ffffff]" : "text-muted hover:text-cream"}`}>
                      <Icon size={12} /> {tab === "js" ? "JavaScript" : tab === "python" ? "Python" : "cURL"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="code-block relative mt-4">
              <button onClick={() => copy(codeSamples[docTab], `doc-${docTab}`)} className="absolute right-2.5 top-2.5 rounded-lg border hairline bg-white/[0.03] p-2 text-muted transition-colors hover:text-cream" aria-label="Copy code">
                {copied === `doc-${docTab}` ? <Check size={14} className="text-lime" /> : <Copy size={14} />}
              </button>
              <pre className="overflow-x-auto p-4 text-[0.72rem] leading-relaxed text-cream/85">{codeSamples[docTab]}</pre>
            </div>

            <h3 className="mt-6 font-mono text-[0.65rem] font-bold uppercase tracking-[0.22em] text-dim">Endpoints</h3>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border hairline">
              {[
                ["POST", "/api/tts", "Synthesize speech · returns audio/mpeg"],
                ["GET", "/api/voices", "List all voices · q, language, gender, category"],
                ["GET", "/api/preview?voiceId=", "Short streamed preview sample"],
                ["GET", "/api/stats", "Platform usage counters"],
              ].map(([method, path, desc]) => (
                <li key={path} className="flex items-center gap-3 bg-panel2 px-3 py-2.5">
                  <span className={`w-11 shrink-0 rounded-md px-1.5 py-0.5 text-center font-mono text-[0.6rem] font-bold ${method === "POST" ? "bg-lime/15 text-lime" : "bg-cyan/15 text-cyan"}`}>{method}</span>
                  <code className="shrink-0 font-mono text-[0.72rem] text-cream/90">{path}</code>
                  <span className="hidden truncate text-[0.68rem] text-dim md:inline">{desc}</span>
                </li>
              ))}
            </ul>

            <h3 className="mt-5 font-mono text-[0.65rem] font-bold uppercase tracking-[0.22em] text-dim">Parameters for /api/tts</h3>
            <div className="mt-2 overflow-hidden rounded-xl border hairline">
              <table className="w-full text-left text-[0.7rem]">
                <thead className="bg-panel3 text-[0.6rem] uppercase tracking-wider text-muted">
                  <tr><th className="px-3 py-2">Field</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Default</th></tr>
                </thead>
                <tbody className="divide-y divide-line bg-panel2 font-mono text-cream/85">
                  {[
                    ["text", "string · required", "—"],
                    ["voiceId", "string", "en-US-AriaNeural"],
                    ["speed", "number 0.5–2", "1"],
                    ["pitch", "integer −12..+12 (st)", "0"],
                    ["volume", "number 0.2–1.5", "1"],
                    ["format", '"audio" | "json"', '"audio"'],
                  ].map(([f, t, d]) => (
                    <tr key={f}><td className="px-3 py-1.5 text-lime">{f}</td><td className="px-3 py-1.5">{t}</td><td className="px-3 py-1.5 text-muted">{d}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="mt-5 font-mono text-[0.65rem] font-bold uppercase tracking-[0.22em] text-dim">Error codes — the honest list</h3>
            <ul className="mt-2 space-y-1.5 text-[0.72rem]">
              {[
                ["400", "missing_text / text_too_long", "Send 1–5,000 characters."],
                ["401", "invalid_api_key", "Key not recognized — create a fresh one."],
                ["404", "voice_not_found", "See GET /api/voices for valid ids."],
                ["502", "synthesis_failed", "Engine hiccup — safe to retry instantly."],
              ].map(([code, name, fix]) => (
                <li key={code} className="flex items-start gap-2"><span className="w-8 shrink-0 font-mono font-bold text-amber-400/90">{code}</span><span><code className="font-mono text-cream/85">{name}</code> — <span className="text-muted">{fix}</span></span></li>
              ))}
              <li className="flex items-start gap-2"><span className="w-8 shrink-0 font-mono font-bold text-lime">429</span><span><span className="font-semibold text-lime">Never happens.</span> <span className="text-muted">No rate limits, no quotas, no throttling.</span></span></li>
            </ul>

            <div className="mt-5 rounded-2xl border border-lime/20 bg-gradient-to-br from-lime/[0.06] to-violet/[0.06] p-4">
              <p className="flex items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-[0.2em] text-lime"><InfinityIcon size={12} /> The Voxa promise</p>
              <p className="mt-1.5 text-[0.76rem] leading-relaxed text-cream/80">No credit card. No trial countdown. No usage emails. Generate a million characters a month if you want — we&rsquo;ll keep the lights on and the voices warm.</p>
            </div>
          </div>
        </div>

        {/* Footer strip */}
        <div className="mt-8 flex items-center justify-center gap-2 text-center font-mono text-[0.68rem] text-dim">
          <ChevronRight size={12} className="text-lime" /> Building something big? Email <span className="text-cyan">partners@voxa.app</span> for volume pricing that is… also free. <ChevronRight size={12} className="text-lime" />
        </div>
      </div>
    </AppShell>
  );
}
