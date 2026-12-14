import { NextResponse } from "next/server";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { desc } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
      .select({
        id: generations.id,
        text: generations.text,
        voiceId: generations.voiceId,
        voiceName: generations.voiceName,
        source: generations.source,
        speed: generations.speed,
        pitch: generations.pitch,
        charCount: generations.charCount,
        mimeType: generations.mimeType,
        createdAt: generations.createdAt,
      })
      .from(generations)
      .orderBy(desc(generations.createdAt))
      .limit(80);
    return NextResponse.json({ generations: rows });
  } catch (err) {
    console.error("generations list failed", err);
    return NextResponse.json({ generations: [] });
  }
}
