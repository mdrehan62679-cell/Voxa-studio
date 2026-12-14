import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, xi-api-key, x-api-key, Authorization",
};

export function v1Error(status: number, code: string, message: string) {
  // Same envelope shape ElevenLabs clients expect: { detail: { status, message } }
  return NextResponse.json({ detail: { status: code, message } }, { status, headers: CORS });
}

/** Returns null when OK, otherwise an error response. Key is read from xi-api-key (or x-api-key / Bearer). */
export async function checkKey(req: NextRequest, charCount = 0): Promise<NextResponse | null> {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const key = req.headers.get("xi-api-key") || req.headers.get("x-api-key") || bearer || "";
  const required = process.env.REQUIRE_API_KEY === "true";
  if (!key) return required ? v1Error(401, "missing_api_key", "Send your key in the xi-api-key header.") : null;
  try {
    const [row] = await db.select().from(apiKeys).where(eq(apiKeys.key, key)).limit(1);
    if (!row) return v1Error(401, "invalid_api_key", "API key not recognized.");
    await db
      .update(apiKeys)
      .set({ requests: sql`${apiKeys.requests} + 1`, chars: sql`${apiKeys.chars} + ${charCount}`, lastUsedAt: new Date() })
      .where(eq(apiKeys.id, row.id));
  } catch (err) {
    console.error("v1 key check failed", err);
  }
  return null;
}
