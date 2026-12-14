"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search, Play, Pause, Heart, ArrowRight, SlidersHorizontal, X, Volume2, BadgeCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { VoiceAvatar } from "@/components/VoiceAvatar";
import { playVoicePreview, onPreviewState } from "@/components/voice-preview";
import { toast } from "@/components/toast";
import { LANGUAGE_COUNT } from "@/lib/voices-data";
import type { Voice } from "@/db/schema";

const GENDERS = ["All", "Female", "Male"] as const;
const CATEGORIES = ["All", "Conversational", "Narration", "News & Broadcast", "Documentary", "Advertising", "Social Media", "Meditation", "Character & Animation", "Storytelling", "Sports"] as const;
const SORTS = [{ id: "popular", label: "Most popular" }, { id: "newest", label: "Newest" }] as const;

export default function VoicesPage() {
  const router = useRouter();
  const [voices, setVoices] = useState<Voice[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [gender, setGender] = useState<(typeof GENDERS)[number]>("All");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [sort, setSort] = useState<"popular" | "newest">("popular");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (gender !== "All") params.set("gender", gender);
    if (category !== "All") params.set("category", category);
    if (favoritesOnly) params.set("favorites", "1");
    params.set("sort", sort);
    const ctrl = new AbortController();
    fetch(`/api/voices?${params}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((data) => setVoices(data.voices ?? []))
      .catch(() => undefined)
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [query, gender, category, sort, favoritesOnly]);

  useEffect(() => onPreviewState((id) => setPreviewingId(id)), []);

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

  const useInStudio = (voice: Voice) => {
    try { window.localStorage.setItem("voxa:selected-voice", voice.id); } catch { /* noop */ }
    toast(`${voice.name} loaded in the Studio.`, "success");
    router.push("/studio");
  };

  const activeFilterCount = (gender !== "All" ? 1 : 0) + (category !== "All" ? 1 : 0) + (favoritesOnly ? 1 : 0) + (query ? 1 : 0);

  const clearFilters = () => {
    setQuery(""); setGender("All"); setCategory("All"); setFavoritesOnly(false);
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.25em] text-lime">The library</p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">
              Every voice, <span className="italic text-muted">one shelf.</span>
            </h1>
            <p className="mt-2 text-[0.88rem] text-muted">Tap any card to preview it — all voices stream instantly, free, with no account.</p>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border hairline bg-panel2 px-4 py-2.5">
            <div className="text-center"><p className="font-display text-xl font-semibold text-lime">{voices.length}</p><p className="text-[0.6rem] uppercase tracking-widest text-dim">Voices</p></div>
            <span className="h-8 w-px bg-line" />
            <div className="text-center"><p className="font-display text-xl font-semibold text-lime">{LANGUAGE_COUNT}</p><p className="text-[0.6rem] uppercase tracking-widest text-dim">Languages</p></div>
            <span className="h-8 w-px bg-line" />
            <div className="text-center"><p className="font-display text-xl font-semibold text-lime">24</p><p className="text-[0.6rem] uppercase tracking-widest text-dim">kHz</p></div>
          </div>
        </div>

        {/* Filter bar */}
        <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="field flex h-12 flex-1 items-center gap-2 px-4">
            <Search size={17} className="shrink-0 text-dim" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, accent, mood, language, use-case…"
              className="h-full w-full bg-transparent text-[0.92rem] outline-none placeholder:text-dim"
              aria-label="Search voices"
            />
            {query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={15} className="text-dim hover:text-cream" /></button>}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto slim-scroll">
            <SlidersHorizontal size={15} className="hidden shrink-0 text-dim sm:block" />
            {GENDERS.map((g) => (
              <button key={g} onClick={() => setGender(g)} className={`chip ${gender === g ? "active" : ""}`}>{g}</button>
            ))}
            <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
            <button onClick={() => setFavoritesOnly((v) => !v)} className={`chip ${favoritesOnly ? "active" : ""}`} aria-pressed={favoritesOnly}>
              <Heart size={12} fill={favoritesOnly ? "currentColor" : "none"} /> Favorites
            </button>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "popular" | "newest")}
              aria-label="Sort voices"
              className="chip cursor-pointer bg-panel2 outline-none"
            >
              {SORTS.map((s) => <option key={s.id} value={s.id} className="bg-panel2">{s.label}</option>)}
            </select>
            {activeFilterCount > 0 && (
              <button onClick={clearFilters} className="chip border-red-400/30 text-red-300 hover:!border-red-400/50">
                <X size={12} /> Clear ({activeFilterCount})
              </button>
            )}
          </div>
        </div>

        {/* Category chips */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 slim-scroll">
          {CATEGORIES.map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={`chip ${category === c ? "active" : ""}`}>{c}</button>
          ))}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-56" />)}
          </div>
        ) : voices.length === 0 ? (
          <div className="mt-16 flex flex-col items-center gap-3 text-center">
            <Volume2 size={30} className="text-dim" />
            <p className="font-display text-xl">Nothing matches that mix.</p>
            <p className="max-w-sm text-[0.85rem] text-muted">Loosen a filter or two — or search for “british narrator”, “japanese news”, “calm female”…</p>
            <button onClick={clearFilters} className="btn btn-ghost mt-2 h-10 px-5 text-[0.85rem]">Clear all filters</button>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {voices.map((voice) => {
              const isPlaying = previewingId === voice.id;
              return (
                <article key={voice.id} className="panel group flex flex-col p-5 transition-all duration-300 hover:-translate-y-1 hover:border-lime/25">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <VoiceAvatar name={voice.name} hue={voice.hue} size={56} />
                      <div>
                        <h2 className="flex items-center gap-1.5 text-[1.02rem] font-semibold leading-tight">
                          {voice.name}
                          {voice.isNew && <span className="rounded bg-violet/20 px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-wider text-violet">New</span>}
                        </h2>
                        <p className="mt-0.5 text-[0.7rem] text-muted">{voice.accent} · {voice.gender}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleFavorite(voice)}
                      aria-label={voice.favorite ? `Remove ${voice.name} from favorites` : `Add ${voice.name} to favorites`}
                      aria-pressed={voice.favorite}
                      className="icon-btn h-9 w-9 shrink-0"
                    >
                      <Heart size={16} className={voice.favorite ? "text-lime" : ""} fill={voice.favorite ? "currentColor" : "none"} />
                    </button>
                  </div>

                  <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-[0.8rem] leading-snug text-muted">{voice.description}</p>

                  <div className="mt-3 flex flex-wrap gap-1">
                    <span className="rounded-md bg-panel3 px-1.5 py-0.5 font-mono text-[0.58rem] uppercase tracking-wider text-cyan">{voice.category}</span>
                    {(voice.tags ?? []).slice(0, 3).map((t) => (
                      <span key={t} className="rounded-md bg-panel2 px-1.5 py-0.5 text-[0.6rem] text-dim">{t}</span>
                    ))}
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-4">
                    <button
                      onClick={() => playVoicePreview(voice.id, (m) => toast(m, "error"))}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-lime/30 bg-lime/[0.07] text-[0.82rem] font-semibold text-lime transition-all hover:bg-lime hover:text-[#ffffff]"
                      aria-label={isPlaying ? `Stop previewing ${voice.name}` : `Preview ${voice.name}`}
                    >
                      {isPlaying ? <><Pause size={15} fill="currentColor" /> Stop</> : <><Play size={15} fill="currentColor" /> Preview</>}
                    </button>
                    <button onClick={() => useInStudio(voice)} className="icon-btn h-11 w-11" title="Use in Studio" aria-label={`Use ${voice.name} in Studio`}>
                      <ArrowRight size={17} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="mt-8 flex items-center justify-center gap-2 text-center font-mono text-[0.68rem] text-dim">
          <BadgeCheck size={13} className="text-lime" /> All voices are synthetic and streamed free — no licensing fees, ever.
        </p>
      </div>
    </AppShell>
  );
}
