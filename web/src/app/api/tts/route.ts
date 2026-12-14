import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { voices, clones, generations, apiKeys } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { synthesizeSpeech, MAX_CHARS } from "@/lib/tts";
import { presetFor } from "@/lib/presets";
import { randomUUID } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RAW_VOICE_RE = /^[a-z]{2,3}-[A-Za-z]{2,4}-[A-Za-z0-9]+Neural$/;

export async function POST(req: NextRequest) {
  let body: {
    text?: string;
    voiceId?: string;
    cloneId?: string;
    speed?: number;
    pitch?: number;
    volume?: number;
    format?: "json" | "audio";
    source?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json", message: "Request body must be JSON." }, { status: 400 });
  }

  const text = (body.text ?? "").toString().trim();
  if (!text) {
    return NextResponse.json({ error: "missing_text", message: "Provide `text` to synthesize." }, { status: 400 });
  }
  if (text.length > MAX_CHARS) {
    return NextResponse.json(
      { error: "text_too_long", message: `Maximum ${MAX_CHARS} characters per request. Send multiple requests — there are no rate limits.` },
      { status: 400 },
    );
  }

  const speed = typeof body.speed === "number" ? body.speed : 1;
  const pitch = typeof body.pitch === "number" ? body.pitch : 0;
  const volume = typeof body.volume === "number" ? body.volume : 1;

  // ── Resolve which voice to use ──────────────────────────────────────────
  let shortName = "en-US-AriaNeural";
  let voiceName = "Aria";
  let voiceIdOut: string | null = body.voiceId ?? null;
  let pitchSt = pitch;
  let presetId: string | null = null;
  let source = body.source === "clone" ? "clone" : body.source === "api" ? "api" : "studio";

  try {
    if (body.cloneId) {
      const [clone] = await db.select().from(clones).where(eq(clones.id, body.cloneId)).limit(1);
      if (!clone) {
        return NextResponse.json({ error: "clone_not_found", message: "That cloned voice no longer exists." }, { status: 404 });
      }
      shortName = clone.baseEdgeVoice;
      voiceName = `${clone.name} (Clone)`;
      voiceIdOut = null;
      source = "clone";
      // pitch-match the clone: semitone offset from the sample's median F0
      const ref = clone.gender === "Male" ? 118 : 214;
      const semis = 12 * Math.log2(Math.max(60, clone.avgPitch) / ref);
      pitchSt = Math.max(-12, Math.min(12, semis)) + pitch;
    } else if (body.voiceId) {
      const [voice] = await db.select().from(voices).where(eq(voices.id, body.voiceId)).limit(1);
      if (voice) {
        shortName = voice.edgeVoice;
        voiceName = voice.name;
        presetId = voice.id;
      } else if (RAW_VOICE_RE.test(body.voiceId)) {
        shortName = body.voiceId;
        voiceName = body.voiceId.replace(/(Neural|-)/g, " ").trim();
        voiceIdOut = body.voiceId;
      } else {
        return NextResponse.json({ error: "voice_not_found", message: "Unknown voiceId. See GET /api/voices." }, { status: 404 });
      }
    }
  } catch (err) {
    console.error("Voice lookup failed", err);
  }

  // ── Optional API-key authentication (usage tracking, never throttled) ───
  const apiKeyHeader = req.headers.get("x-api-key");
  let apiKeyId: string | null = null;
  if (apiKeyHeader) {
    try {
      const [keyRow] = await db.select().from(apiKeys).where(eq(apiKeys.key, apiKeyHeader)).limit(1);
      if (!keyRow) {
        return NextResponse.json({ error: "invalid_api_key", message: "This API key is not recognized. Create one in the dashboard — free, unlimited." }, { status: 401 });
      }
      apiKeyId = keyRow.id;
      source = "api";
      await db
        .update(apiKeys)
        .set({ requests: sql`${apiKeys.requests} + 1`, chars: sql`${apiKeys.chars} + ${text.length}`, lastUsedAt: new Date() })
        .where(eq(apiKeys.id, keyRow.id));
    } catch (err) {
      console.error("API key accounting failed", err);
    }
  }

  // ── Synthesize ──────────────────────────────────────────────────────────
  let audio: Buffer;
  try {
    const preset = presetFor(presetId);
    audio = await synthesizeSpeech(text, shortName, { speed: speed * preset.speed, pitchSt: pitchSt + preset.pitchSt, volume });
  } catch (err) {
    console.error("Synthesis failed", err);
    return NextResponse.json(
      { error: "synthesis_failed", message: "The synthesis engine could not produce audio. Please retry." },
      { status: 502 },
    );
  }

  const id = randomUUID();
  const mimeType = "audio/mpeg";
  try {
    await db.insert(generations).values({
      id,
      text,
      voiceId: voiceIdOut,
      voiceName,
      source,
      speed,
      pitch,
      volume,
      charCount: text.length,
      audioBase64: audio.toString("base64"),
      mimeType,
      apiKeyId,
    });
  } catch (err) {
    console.error("Failed to persist generation", err);
  }

  if (body.format === "json") {
    return NextResponse.json({
      id,
      voice: voiceName,
      voiceId: voiceIdOut,
      source,
      mimeType,
      charCount: text.length,
      audioBase64: audio.toString("base64"),
    });
  }

  return new NextResponse(new Uint8Array(audio), {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(audio.length),
      "Cache-Control": "no-store",
      "x-generation-id": id,
      "x-voice": voiceName,
      "Access-Control-Expose-Headers": "x-generation-id, x-voice",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-api-key",
    },
  });
}
