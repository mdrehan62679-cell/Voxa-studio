import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { clones } from "@/db/schema";
import { desc } from "drizzle-orm";
import { randomUUID } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_BY_ACCENT: Record<string, { female: string; male: string }> = {
  American: { female: "en-US-AriaNeural", male: "en-US-GuyNeural" },
  British: { female: "en-GB-SoniaNeural", male: "en-GB-RyanNeural" },
  Australian: { female: "en-AU-NatashaNeural", male: "en-AU-WilliamNeural" },
  Indian: { female: "en-IN-NeerjaNeural", male: "en-IN-PrabhatNeural" },
  Irish: { female: "en-IE-EmilyNeural", male: "en-IE-ConnorNeural" },
  Canadian: { female: "en-CA-ClaraNeural", male: "en-CA-LiamNeural" },
  Spanish: { female: "es-MX-DaliaNeural", male: "es-MX-JorgeNeural" },
  French: { female: "fr-FR-DeniseNeural", male: "fr-FR-HenriNeural" },
  German: { female: "de-DE-KatjaNeural", male: "de-DE-ConradNeural" },
  Japanese: { female: "ja-JP-NanamiNeural", male: "ja-JP-KeitaNeural" },
  Chinese: { female: "zh-CN-XiaoxiaoNeural", male: "zh-CN-YunxiNeural" },
  Brazilian: { female: "pt-BR-FranciscaNeural", male: "pt-BR-AntonioNeural" },
};

export async function GET() {
  try {
    const rows = await db.select().from(clones).orderBy(desc(clones.createdAt)).limit(50);
    return NextResponse.json({ clones: rows });
  } catch (err) {
    console.error("clones list failed", err);
    return NextResponse.json({ clones: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      description?: string;
      gender?: string;
      accent?: string;
      avgPitch?: number;
      pitchRange?: number;
      sampleDuration?: number;
    };
    const name = (body.name ?? "").trim().slice(0, 60);
    if (!name) return NextResponse.json({ error: "missing_name", message: "Give your clone a name." }, { status: 400 });

    const gender = body.gender === "Male" ? "Male" : "Female";
    const accent = (body.accent ?? "American").slice(0, 40);
    const family = BASE_BY_ACCENT[accent] ?? BASE_BY_ACCENT.American;
    const baseEdgeVoice = gender === "Male" ? family.male : family.female;

    const id = randomUUID();
    const record = {
      id,
      name,
      description: (body.description ?? "").trim().slice(0, 200),
      gender,
      accent,
      baseEdgeVoice,
      avgPitch: Math.max(70, Math.min(500, Number(body.avgPitch) || (gender === "Male" ? 118 : 214))),
      pitchRange: Math.max(10, Math.min(400, Number(body.pitchRange) || 90)),
      sampleDuration: Math.max(0, Number(body.sampleDuration) || 0),
    };
    const [inserted] = await db.insert(clones).values(record).returning();
    return NextResponse.json({ clone: inserted ?? record });
  } catch (err) {
    console.error("clone creation failed", err);
    return NextResponse.json({ error: "create_failed", message: "Could not save the clone. Is the database reachable?" }, { status: 500 });
  }
}
