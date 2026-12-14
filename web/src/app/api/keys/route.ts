import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { desc } from "drizzle-orm";
import { randomBytes, randomUUID } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function maskKey(key: string): string {
  return `${key.slice(0, 12)}${"•".repeat(10)}${key.slice(-4)}`;
}

export async function GET() {
  try {
    const rows = await db.select().from(apiKeys).orderBy(desc(apiKeys.createdAt)).limit(50);
    return NextResponse.json({
      keys: rows.map((r) => ({
        id: r.id,
        name: r.name,
        masked: maskKey(r.key),
        requests: r.requests,
        chars: r.chars,
        lastUsedAt: r.lastUsedAt,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error("keys list failed", err);
    return NextResponse.json({ keys: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { name?: string };
    const name = (body.name ?? "My API key").trim().slice(0, 80) || "My API key";
    const key = `vx_live_${randomBytes(24).toString("base64url")}`;
    const id = randomUUID();
    await db.insert(apiKeys).values({ id, name, key });
    return NextResponse.json({
      id,
      name,
      key, // full key — returned once, at creation time only
      masked: maskKey(key),
      requests: 0,
      chars: 0,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("key creation failed", err);
    return NextResponse.json({ error: "create_failed", message: "Could not create the key. Is the database reachable?" }, { status: 500 });
  }
}
