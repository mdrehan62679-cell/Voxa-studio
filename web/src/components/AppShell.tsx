"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  AudioLines,
  LayoutGrid,
  Fingerprint,
  History,
  KeyRound,
  Infinity as InfinityIcon,
  Sparkles,
  Home,
  Languages,
  MessagesSquare,
} from "lucide-react";
import { Logo } from "./Logo";
import { Toaster } from "./Toaster";

const NAV = [
  { href: "/studio", label: "Text to Speech", icon: AudioLines, section: "Create" },
  { href: "/dialogue", label: "Dialogue", icon: MessagesSquare, section: "Create" },
  { href: "/dubbing", label: "AI Dubbing", icon: Languages, section: "Create" },
  { href: "/cloning", label: "Voice Cloning", icon: Fingerprint, section: "Create" },
  { href: "/voices", label: "Voice Library", icon: LayoutGrid, section: "Library" },
  { href: "/history", label: "History", icon: History, section: "Library" },
  { href: "/api-keys", label: "API & Docs", icon: KeyRound, section: "Developer" },
] as const;

const MOBILE_NAV = [
  { href: "/studio", label: "Speech", icon: AudioLines },
  { href: "/dubbing", label: "Dubbing", icon: Languages },
  { href: "/voices", label: "Voices", icon: LayoutGrid },
  { href: "/cloning", label: "Clone", icon: Fingerprint },
  { href: "/api-keys", label: "API", icon: KeyRound },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-[100dvh] bg-void text-cream">
      {/* ── Desktop sidebar ─────────────────────────────────────────── */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r hairline bg-white lg:flex">
        <div className="flex h-16 items-center border-b hairline px-5">
          <Link href="/" aria-label="Voxa home" className="transition-opacity hover:opacity-80">
            <Logo size={30} />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 slim-scroll" aria-label="Primary">
          {["Create", "Library", "Developer"].map((section) => (
            <div key={section} className="mb-4">
              <p className="mb-1.5 px-2.5 text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-dim">
                {section}
              </p>
              <ul className="space-y-0.5">
                {NAV.filter((item) => item.section === section).map((item) => {
                  const active = isActive(pathname, item.href);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`group flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-[0.86rem] font-medium transition-all duration-200 ${
                          active
                            ? "bg-panel3 text-cream shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                            : "text-muted hover:bg-panel2 hover:text-cream"
                        }`}
                      >
                        <Icon
                          size={18}
                          strokeWidth={active ? 2.2 : 1.8}
                          className={active ? "text-lime" : "text-dim transition-colors group-hover:text-lime/80"}
                        />
                        <span className="flex-1">{item.label}</span>
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-lime" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t hairline p-3">
          <div className="rounded-2xl border border-line bg-panel2 p-4">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-lime" />
              <p className="text-[0.72rem] font-bold uppercase tracking-[0.14em] text-lime">Free forever</p>
            </div>
            <p className="mt-2 text-[0.78rem] leading-snug text-cream/80">
              Every voice, every clone, unlimited characters, zero rate limits.
            </p>
            <Link
              href="/api-keys"
              className="mt-3 flex items-center gap-1.5 text-[0.75rem] font-semibold text-lime transition-colors hover:text-[#2a2a2a]"
            >
              Get your free API key
              <span aria-hidden>→</span>
            </Link>
          </div>
          <p className="mt-3 px-1 text-center text-[0.62rem] text-dim">Voxa · free voice studio</p>
        </div>
      </aside>

      {/* ── Mobile top bar ──────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b hairline bg-white/90 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/" aria-label="Voxa home">
          <Logo size={26} />
        </Link>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-panel2 px-2.5 py-1 text-[0.65rem] font-bold text-cream">
            <InfinityIcon size={12} strokeWidth={2.5} /> UNLIMITED
          </span>
          <Link href="/" aria-label="Back to site home" className="icon-btn h-8 w-8 lg:hidden">
            <Home size={16} />
          </Link>
        </div>
      </header>

      {/* ── Content ─────────────────────────────────────────────────── */}
      <main className="min-h-[100dvh] pb-[76px] lg:pb-0 lg:pl-[232px]">
        <div className="mx-auto w-full max-w-[1440px]">{children}</div>
      </main>

      {/* ── Mobile bottom tab bar ───────────────────────────────────── */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t hairline bg-white/92 backdrop-blur-2xl lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Primary mobile"
      >
        <div className="grid h-[60px] grid-cols-5">
          {MOBILE_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="flex flex-col items-center justify-center gap-0.5 transition-colors"
              >
                <Icon
                  size={20}
                  strokeWidth={active ? 2.2 : 1.7}
                  className={active ? "text-lime" : "text-muted"}
                />
                <span
                  className={`text-[0.58rem] font-semibold tracking-wide ${
                    active ? "text-lime" : "text-muted"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <Toaster />
    </div>
  );
}
