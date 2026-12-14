import { workerConfig } from "@/lib/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Streams the finished dubbed video from the worker without buffering it in memory. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const worker = workerConfig();
  if (!worker.base) return new Response("Worker not configured", { status: 503 });

  const headers: Record<string, string> = { ...worker.headers };
  const range = req.headers.get("range");
  if (range) headers.range = range;

  const upstream = await fetch(`${worker.base}/jobs/${id}/download`, { headers });
  if (!upstream.ok && upstream.status !== 206) return new Response("Not ready", { status: upstream.status });

  const out = new Headers();
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  out.set("content-disposition", `attachment; filename="dubbed-${id.slice(0, 8)}.mp4"`);
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
