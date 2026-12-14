import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dubbingJobs } from "@/db/schema";
import { workerConfig } from "@/lib/worker";
import { DUB_LANGUAGES } from "@/lib/dubbing-langs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.select().from(dubbingJobs).orderBy(desc(dubbingJobs.createdAt)).limit(50);
  return NextResponse.json({ jobs: rows });
}

export async function POST(req: NextRequest) {
  let body: { url?: string; targetLang?: string; sourceLang?: string; voiceGender?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json", message: "Body must be JSON." }, { status: 400 });
  }

  const url = (body.url ?? "").trim();
  if (!/^https?:\/\/\S+$/i.test(url)) {
    return NextResponse.json({ error: "invalid_url", message: "Paste a full video link (https://...)." }, { status: 400 });
  }
  const targetLang = body.targetLang ?? "";
  if (!DUB_LANGUAGES.some((l) => l.code === targetLang)) {
    return NextResponse.json({ error: "invalid_language", message: "Pick a target language." }, { status: 400 });
  }
  const sourceLang = !body.sourceLang || body.sourceLang === "auto" ? "auto" : body.sourceLang;
  const voiceGender = body.voiceGender === "female" ? "female" : "male";

  const id = randomUUID();
  const worker = workerConfig();
  await db.insert(dubbingJobs).values({ id, sourceUrl: url, sourceLang, targetLang, voiceGender });

  if (!worker.base) {
    const message = "Dubbing worker is not configured. Set DUBBING_WORKER_URL (see worker/README.md).";
    await db.update(dubbingJobs).set({ status: "failed", message, updatedAt: new Date() }).where(eq(dubbingJobs.id, id));
    return NextResponse.json({ error: "worker_not_configured", message, id }, { status: 503 });
  }

  try {
    const res = await fetch(`${worker.base}/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...worker.headers },
      body: JSON.stringify({ job_id: id, url, source_lang: sourceLang, target_lang: targetLang, voice_gender: voiceGender }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`worker answered ${res.status}`);
    await db.update(dubbingJobs).set({ status: "running", stage: "queued", updatedAt: new Date() }).where(eq(dubbingJobs.id, id));
  } catch (err) {
    const message = `Could not reach the dubbing worker: ${err instanceof Error ? err.message : "unknown error"}`;
    await db.update(dubbingJobs).set({ status: "failed", message, updatedAt: new Date() }).where(eq(dubbingJobs.id, id));
    return NextResponse.json({ error: "worker_unreachable", message, id }, { status: 502 });
  }

  const [job] = await db.select().from(dubbingJobs).where(eq(dubbingJobs.id, id)).limit(1);
  return NextResponse.json({ job }, { status: 201 });
}
