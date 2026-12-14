import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { voices } from "@/db/schema";
import { desc } from "drizzle-orm";
import { CORS, checkKey } from "@/lib/v1-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ElevenLabs-style voice list: GET /v1/voices */
export async function GET(req: NextRequest) {
  const denied = await checkKey(req);
  if (denied) return denied;
  const rows = await db.select().from(voices).orderBy(desc(voices.popularity));
  return NextResponse.json(
    {
      voices: rows.map((v) => ({
        voice_id: v.id,
        name: v.name,
        category: "premade",
        description: v.description,
        labels: { accent: v.accent, gender: v.gender.toLowerCase(), language: v.languageCode, use_case: v.category },
        preview_url: null,
      })),
    },
    { headers: CORS },
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
