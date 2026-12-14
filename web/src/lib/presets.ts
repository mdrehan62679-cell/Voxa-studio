/**
 * Character presets. Each premium "character" voice is a base neural voice plus a
 * fixed speed / pitch shape, so e.g. Ultron Prime sounds colder and heavier than the
 * base voice it is built on. Applied on the server for every TTS path.
 */
export type VoicePreset = { speed: number; pitchSt: number };

export const VOICE_PRESETS: Record<string, VoicePreset> = {
  "ur-uzma": { speed: 1.0, pitchSt: 0 },
  "ur-gul": { speed: 1.0, pitchSt: 0 },
  "ur-uzma-soft": { speed: 0.92, pitchSt: 1 },
  "ur-uzma-news": { speed: 1.07, pitchSt: 0 },
  "ur-gul-bright": { speed: 1.06, pitchSt: 2 },
  "ur-gul-deep": { speed: 0.93, pitchSt: -2 },
  "ur-asad-deep": { speed: 0.9, pitchSt: -3 },
  "ur-asad-young": { speed: 1.06, pitchSt: 2 },
  "ur-asad-news": { speed: 1.08, pitchSt: 0 },
  "ur-salman-narrator": { speed: 0.92, pitchSt: -2 },
  "ur-salman-bright": { speed: 1.07, pitchSt: 1 },
  "ur-salman-deep": { speed: 0.9, pitchSt: -4 },
  "ultron-prime": { speed: 0.9, pitchSt: -4 },
  "ultron-menace": { speed: 0.86, pitchSt: -5 },
  "ultron-hindi": { speed: 0.92, pitchSt: -3 },
  "ultron-hinglish": { speed: 0.95, pitchSt: -3 },
  "jarvis-uk": { speed: 0.98, pitchSt: -1 },
  "friday-ai": { speed: 1.0, pitchSt: 0 },
  "boss-assistant-hindi": { speed: 1.0, pitchSt: 0 },
};

export function presetFor(voiceId: string | null | undefined): VoicePreset {
  return (voiceId && VOICE_PRESETS[voiceId]) || { speed: 1, pitchSt: 0 };
}
