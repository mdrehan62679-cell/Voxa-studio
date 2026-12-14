import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await db.delete(apiKeys).where(eq(apiKeys.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("key delete failed", err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
