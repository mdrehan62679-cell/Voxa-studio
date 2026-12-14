"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import type { ToastKind } from "./toast";

type ToastItem = { id: number; message: string; kind: ToastKind };

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    let counter = 0;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; kind: ToastKind }>).detail;
      const id = ++counter;
      setItems((prev) => [...prev.slice(-2), { id, ...detail }]);
      window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4200);
    };
    window.addEventListener("vx-toast", handler);
    return () => window.removeEventListener("vx-toast", handler);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-[70] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2 lg:bottom-6">
      {items.map((item) => {
        const Icon = item.kind === "success" ? CheckCircle2 : item.kind === "error" ? AlertCircle : Info;
        const tint = item.kind === "success" ? "text-lime" : item.kind === "error" ? "text-red-400" : "text-cyan";
        return (
          <div
            key={item.id}
            className="glass pointer-events-auto flex items-start gap-2.5 rounded-2xl px-4 py-3 shadow-2xl shadow-black/50 fade-up"
            role="status"
          >
            <Icon size={18} className={`mt-0.5 shrink-0 ${tint}`} strokeWidth={2.2} />
            <p className="flex-1 text-[0.83rem] leading-snug text-cream/95">{item.message}</p>
            <button
              aria-label="Dismiss notification"
              className="shrink-0 text-muted transition-colors hover:text-cream"
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
