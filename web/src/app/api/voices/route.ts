import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { voices } from "@/db/schema";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const language = searchParams.get("language") ?? "";
  const gender = searchParams.get("gender") ?? "";
  const category = searchParams.get("category") ?? "";
  const favorites = searchParams.get("favorites") === "1";
  const sort = searchParams.get("sort") ?? "popular";

  const conditions = [];
  if (q) {
    // Split query into tokens so "deep calm hindi" matches voices containing all three words.
    const tokens = q.split(/\s+/).filter(Boolean).slice(0, 6);
    const tokenConditions = tokens.map((token) => {
      const pattern = `%${token}%`;
      return or(
        ilike(voices.name, pattern),
        ilike(voices.accent, pattern),
        ilike(voices.language, pattern),
        ilike(voices.category, pattern),
        ilike(voices.description, pattern),
        sql`${voices.tags}::text ILIKE ${pattern}`,
      )!;
    });
    if (tokenConditions.length === 1) {
      conditions.push(tokenConditions[0]);
    } else if (tokenConditions.length > 1) {
      conditions.push(and(...tokenConditions));
    }
  }
  if (language) conditions.push(eq(voices.languageCode, language));
  if (gender) conditions.push(eq(voices.gender, gender));
  if (category) conditions.push(eq(voices.category, category));
  if (favorites) conditions.push(eq(voices.favorite, true));

  try {
    const rows = await db
      .select()
      .from(voices)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(sort === "newest" ? desc(voices.isNew) : desc(voices.popularity), desc(voices.popularity))
      .limit(200);
    return NextResponse.json({ voices: rows });
  } catch (err) {
    console.error("voices query failed", err);
    return NextResponse.json({ voices: [] });
  }
}
