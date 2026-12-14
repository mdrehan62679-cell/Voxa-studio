import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { dubbingJobs } from "@/db/schema";
import { workerConfig } from "@/lib/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Returns the job, refreshing progress from the worker while it is still running. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const [job] = await db.select().from(dubbingJobs).where(eq(dubbingJobs.id, id)).limit(1);
  if (!job) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (job.status === "done" || job.status === "failed") return NextResponse.json({ job });

  const worker = workerConfig();
  if (!worker.base) return NextResponse.json({ job });
  try {
    const res = await fetch(`${worker.base}/jobs/${id}`, { headers: worker.headers, signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const w = (await res.json()) as {
        status: string; stage: string; progress: number; message?: string | null; detected_lang?: string | null; title?: string | null;
      };
      await db
        .update(dubbingJobs)
        .set({
          status: w.status,
          stage: w.stage,
          progress: Math.round(w.progress ?? 0),
          message: w.message ?? null,
          detectedLang: w.detected_lang ?? job.detectedLang,
          title: w.title ?? job.title,
          updatedAt: new Date(),
        })
        .where(eq(dubbingJobs.id, id));
    }
  } catch {
    /* worker briefly unreachable: keep the last known state */
  }
  const [fresh] = await db.select().from(dubbingJobs).where(eq(dubbingJobs.id, id)).limit(1);
  return NextResponse.json({ job: fresh });
}
