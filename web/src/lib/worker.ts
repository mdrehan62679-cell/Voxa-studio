export function workerConfig() {
  const base = (process.env.DUBBING_WORKER_URL || "").replace(/\/+$/, "");
  const token = process.env.DUBBING_WORKER_TOKEN || "";
  return { base, token, headers: { "x-worker-token": token } as Record<string, string> };
}
