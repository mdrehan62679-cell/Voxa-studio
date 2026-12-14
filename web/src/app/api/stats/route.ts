import { NextResponse } from "next/server";
import { db } from "@/db";
import { voices, generations, apiKeys, clones } from "@/db/schema";
import { sql, eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [v] = await db.select({ count: sql<number>`count(*)::int` }).from(voices);
    const [g] = await db
      .select({
        count: sql<number>`count(*)::int`,
        chars: sql<number>`coalesce(sum(${generations.charCount}), 0)::int`,
      })
      .from(generations);
    const [k] = await db
      .select({
        keys: sql<number>`count(*)::int`,
        requests: sql<number>`coalesce(sum(${apiKeys.requests}), 0)::int`,
      })
      .from(apiKeys);
    const [c] = await db.select({ count: sql<number>`count(*)::int` }).from(clones);
    const [f] = await db.select({ count: sql<number>`count(*)::int` }).from(voices).where(eq(voices.favorite, true));
    return NextResponse.json({
      voices: v?.count ?? 0,
      generations: g?.count ?? 0,
      characters: g?.chars ?? 0,
      apiKeys: k?.keys ?? 0,
      apiRequests: k?.requests ?? 0,
      clones: c?.count ?? 0,
      favorites: f?.count ?? 0,
    });
  } catch (err) {
    console.error("stats failed", err);
    return NextResponse.json({ voices: 0, generations: 0, characters: 0, apiKeys: 0, apiRequests: 0, clones: 0, favorites: 0 });
  }
}
