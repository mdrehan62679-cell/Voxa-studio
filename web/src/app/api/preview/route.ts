import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { voices } from "@/db/schema";
import { eq } from "drizzle-orm";
import { synthesizeSpeech } from "@/lib/tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// In-memory preview cache — previews are short, deterministic phrases.
const previewCache = new Map<string, { audio: Buffer; at: number }>();
const CACHE_LIMIT = 150;
const PREVIEW_TEXT = "This is how I sound — warm, natural and alive.";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const voiceId = searchParams.get("voiceId");
  if (!voiceId) {
    return NextResponse.json({ error: "missing_voice", message: "Pass ?voiceId=" }, { status: 400 });
  }

  let shortName = voiceId;
  try {
    const [voice] = await db.select().from(voices).where(eq(voices.id, voiceId)).limit(1);
    if (voice) shortName = voice.edgeVoice;
  } catch {
    // fall through — attempt synthesis with the raw id
  }

  const cached = previewCache.get(shortName);
  if (cached) {
    return new NextResponse(new Uint8Array(cached.audio), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=86400", "x-preview": "cache" },
    });
  }

  try {
    const audio = await synthesizeSpeech(PREVIEW_TEXT, shortName, { speed: 1 });
    if (previewCache.size >= CACHE_LIMIT) {
      const oldest = [...previewCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) previewCache.delete(oldest[0]);
    }
    previewCache.set(shortName, { audio, at: Date.now() });
    return new NextResponse(new Uint8Array(audio), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=86400", "x-preview": "fresh" },
    });
  } catch (err) {
    console.error("Preview synthesis failed", err);
    return NextResponse.json({ error: "preview_failed", message: "Voice preview is unavailable right now." }, { status: 502 });
  }
}
