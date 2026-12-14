import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const MAX_CHARS = 5000;

function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export type SynthesisOptions = {
  /** Speaking rate, 0.5 – 2.0 (1 = normal) */
  speed?: number;
  /** Pitch offset in semitones, -12 – +12 */
  pitchSt?: number;
  /** Volume, 0.2 – 1.5 (1 = normal) */
  volume?: number;
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export async function synthesizeSpeech(
  rawText: string,
  voiceShortName: string,
  options: SynthesisOptions = {},
): Promise<Buffer> {
  const text = rawText.trim();
  if (!text) throw new Error("Empty text");

  const speed = clamp(options.speed ?? 1, 0.5, 2);
  const pitchSt = clamp(options.pitchSt ?? 0, -12, 12);
  const volume = clamp(options.volume ?? 1, 0.2, 1.5);

  const ratePct = Math.round((speed - 1) * 100);
  const rate = `${ratePct >= 0 ? "+" : ""}${ratePct}%`;
  const pitchPct = Math.round((Math.pow(2, pitchSt / 12) - 1) * 100);
  const pitch = `${pitchPct >= 0 ? "+" : ""}${pitchPct}%`;
  const volumePct = Math.round((volume - 1) * 100);
  const volumeStr = `${volumePct >= 0 ? "+" : ""}${volumePct}%`;

  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 60000 });
  try {
    await tts.setMetadata(voiceShortName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const result = (await tts.toStream(escapeXml(text), { rate, pitch, volume: volumeStr })) as unknown as {
      audioStream: NodeJS.ReadableStream;
    };
    const stream = (result && (result as { audioStream?: NodeJS.ReadableStream }).audioStream) || (result as unknown as NodeJS.ReadableStream);

    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Synthesis timed out")), 45000);
      stream.on("data", (chunk: Buffer | Uint8Array) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      stream.on("end", () => { clearTimeout(timer); resolve(); });
      stream.on("close", () => { clearTimeout(timer); resolve(); });
      stream.on("error", (err: Error) => { clearTimeout(timer); reject(err); });
    });

    const buffer = Buffer.concat(chunks);
    if (buffer.length < 512) throw new Error("Synthesis returned no audio");
    return buffer;
  } finally {
    try { tts.close(); } catch { /* noop */ }
  }
}
