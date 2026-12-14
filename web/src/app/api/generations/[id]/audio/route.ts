import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const [row] = await db
      .select({ audioBase64: generations.audioBase64, mimeType: generations.mimeType })
      .from(generations)
      .where(eq(generations.id, id))
      .limit(1);
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const audio = Buffer.from(row.audioBase64, "base64");
    return new NextResponse(new Uint8Array(audio), {
      headers: {
        "Content-Type": row.mimeType,
        "Content-Length": String(audio.length),
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    console.error("generation audio failed", err);
    return NextResponse.json({ error: "audio_failed" }, { status: 500 });
  }
}
