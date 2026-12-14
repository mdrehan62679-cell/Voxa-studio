import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { voices } from "@/db/schema";
import { eq } from "drizzle-orm";
import { synthesizeSpeech, MAX_CHARS } from "@/lib/tts";
import { presetFor } from "@/lib/presets";
import { CORS, checkKey, v1Error } from "@/lib/v1-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RAW_VOICE_RE = /^[a-z]{2,3}-[A-Za-z]{2,4}-[A-Za-z0-9]+Neural$/;

/**
 * ElevenLabs-compatible endpoint:
 *   POST /v1/text-to-speech/{voice_id}   (header: xi-api-key)
 *   body: { text, model_id?, voice_settings?: { speed? } }
 * Point any ElevenLabs client at this server's base URL and use a Voxa voice ID such as "ultron-prime".
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ voiceId: string }> }) {
  const { voiceId } = await ctx.params;

  let body: { text?: string; voice_settings?: { speed?: number } };
  try {
    body = await req.json();
  } catch {
    return v1Error(400, "invalid_json", "Body must be JSON.");
  }
  const text = (body.text ?? "").toString().trim();
  if (!text) return v1Error(422, "missing_text", "`text` is required.");
  if (text.length > MAX_CHARS) return v1Error(400, "text_too_long", `Max ${MAX_CHARS} characters per request.`);

  const denied = await checkKey(req, text.length);
  if (denied) return denied;

  let shortName: string | null = null;
  let presetId: string | null = null;
  try {
    const [row] = await db.select().from(voices).where(eq(voices.id, voiceId)).limit(1);
    if (row) {
      shortName = row.edgeVoice;
      presetId = row.id;
    }
  } catch (err) {
    console.error("v1 voice lookup failed", err);
  }
  if (!shortName && RAW_VOICE_RE.test(voiceId)) shortName = voiceId;
  if (!shortName) return v1Error(404, "voice_not_found", "Unknown voice_id. List voices with GET /v1/voices.");

  const preset = presetFor(presetId);
  const reqSpeed = typeof body.voice_settings?.speed === "number" ? body.voice_settings.speed : 1;

  try {
    const audio = await synthesizeSpeech(text, shortName, { speed: reqSpeed * preset.speed, pitchSt: preset.pitchSt });
    return new NextResponse(new Uint8Array(audio), {
      status: 200,
      headers: { ...CORS, "Content-Type": "audio/mpeg", "Content-Length": String(audio.length), "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("v1 synthesis failed", err);
    return v1Error(502, "synthesis_failed", "Could not produce audio. Retry.");
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
