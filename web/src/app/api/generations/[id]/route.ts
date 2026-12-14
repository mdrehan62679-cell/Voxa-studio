import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await db.delete(generations).where(eq(generations.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("generation delete failed", err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
