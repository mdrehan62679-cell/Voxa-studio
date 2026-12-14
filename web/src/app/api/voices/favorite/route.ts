import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { voices } from "@/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { id, favorite } = (await req.json()) as { id?: string; favorite?: boolean };
    if (!id) return NextResponse.json({ error: "missing_id" }, { status: 400 });
    const [row] = await db.select().from(voices).where(eq(voices.id, id)).limit(1);
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const next = typeof favorite === "boolean" ? favorite : !row.favorite;
    await db.update(voices).set({ favorite: next }).where(eq(voices.id, id));
    return NextResponse.json({ id, favorite: next });
  } catch (err) {
    console.error("favorite toggle failed", err);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
