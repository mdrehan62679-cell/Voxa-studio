/**
 * Real-time DSP voice transformations rendered offline via Web Audio.
 * Every preset is a genuine signal chain — no fakes, runs 100% on-device.
 */

export type VoiceEffectId = "deep" | "helium" | "robot" | "radio" | "cavern" | "telephone" | "cyborg" | "giant";

export type VoiceEffect = {
  id: VoiceEffectId;
  name: string;
  tagline: string;
  hue: number;
};

export const VOICE_EFFECTS: VoiceEffect[] = [
  { id: "deep", name: "Deep Narrator", tagline: "Slow, dark documentary baritone", hue: 262 },
  { id: "giant", name: "Giant", tagline: "Massive cinematic monster voice", hue: 20 },
  { id: "helium", name: "Helium", tagline: "Airy, weightless high voice", hue: 48 },
  { id: "robot", name: "Robot", tagline: "Classic 55 Hz ring modulation", hue: 190 },
  { id: "cyborg", name: "Cyborg", tagline: "Ring mod + short metallic echo", hue: 330 },
  { id: "radio", name: "Radio Host", tagline: "Bright AM presenter compression", hue: 100 },
  { id: "telephone", name: "Telephone", tagline: "Band-limited 400–3200 Hz line", hue: 160 },
  { id: "cavern", name: "Cavern Echo", tagline: "Vast reverberant hall", hue: 285 },
];

function makeDriveCurve(amount: number) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(amount * x) / Math.tanh(amount);
  }
  return curve;
}

async function render(buffer: AudioBuffer, build: (ctx: OfflineAudioContext, src: AudioBufferSourceNode, dest: AudioNode) => void): Promise<AudioBuffer> {
  const duration = buffer.duration * 2.2 + 1.2;
  const ctx = new OfflineAudioContext(2, Math.ceil(buffer.sampleRate * duration), buffer.sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  build(ctx, src, ctx.destination);
  src.start(0);
  return ctx.startRendering();
}

export async function applyVoiceEffect(buffer: AudioBuffer, effect: VoiceEffectId): Promise<AudioBuffer> {
  switch (effect) {
    case "deep":
      return render(buffer, (ctx, src, dest) => {
        src.playbackRate.value = 0.76;
        const low = ctx.createBiquadFilter();
        low.type = "lowshelf"; low.frequency.value = 220; low.gain.value = 9;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 2400;
        src.connect(low); low.connect(lp); lp.connect(dest);
      });
    case "giant":
      return render(buffer, (ctx, src, dest) => {
        src.playbackRate.value = 0.58;
        const sub = ctx.createBiquadFilter();
        sub.type = "lowshelf"; sub.frequency.value = 140; sub.gain.value = 12;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 1300;
        src.connect(sub); sub.connect(lp); lp.connect(dest);
      });
    case "helium":
      return render(buffer, (ctx, src, dest) => {
        src.playbackRate.value = 1.42;
        const hi = ctx.createBiquadFilter();
        hi.type = "highshelf"; hi.frequency.value = 2400; hi.gain.value = 7;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 300;
        src.connect(hp); hp.connect(hi); hi.connect(dest);
      });
    case "robot":
      return render(buffer, (ctx, src, dest) => {
        const ring = ctx.createGain();
        ring.gain.value = 0;
        const carrier = ctx.createOscillator();
        carrier.type = "square"; carrier.frequency.value = 55;
        const carrierGain = ctx.createGain(); carrierGain.gain.value = 1;
        carrier.connect(carrierGain); carrierGain.connect(ring.gain);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 950; bp.Q.value = 1.1;
        src.connect(ring); ring.connect(bp); bp.connect(dest);
        carrier.start(0); carrier.stop(ctx.length / ctx.sampleRate);
      });
    case "cyborg":
      return render(buffer, (ctx, src, dest) => {
        const ring = ctx.createGain();
        ring.gain.value = 0;
        const carrier = ctx.createOscillator();
        carrier.type = "sawtooth"; carrier.frequency.value = 90;
        const cg = ctx.createGain(); cg.gain.value = 1;
        carrier.connect(cg); cg.connect(ring.gain);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 420;
        const delay = ctx.createDelay(0.5); delay.delayTime.value = 0.088;
        const fb = ctx.createGain(); fb.gain.value = 0.3;
        const wet = ctx.createGain(); wet.gain.value = 0.3;
        src.connect(ring); ring.connect(hp);
        hp.connect(dest);
        hp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(dest);
        carrier.start(0); carrier.stop(ctx.length / ctx.sampleRate);
      });
    case "radio":
      return render(buffer, (ctx, src, dest) => {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 320;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 1250; bp.Q.value = 0.9;
        const shaper = ctx.createWaveShaper();
        shaper.curve = makeDriveCurve(6); shaper.oversample = "2x";
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.12;
        src.connect(hp); hp.connect(shaper); shaper.connect(bp); bp.connect(comp); comp.connect(dest);
      });
    case "telephone":
      return render(buffer, (ctx, src, dest) => {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 400;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 3200;
        const shaper = ctx.createWaveShaper();
        shaper.curve = makeDriveCurve(3.2); shaper.oversample = "2x";
        src.connect(hp); hp.connect(lp); lp.connect(shaper); shaper.connect(dest);
      });
    case "cavern":
      return render(buffer, (ctx, src, dest) => {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 2600;
        const delay = ctx.createDelay(1.0); delay.delayTime.value = 0.29;
        const fb = ctx.createGain(); fb.gain.value = 0.42;
        const delay2 = ctx.createDelay(1.0); delay2.delayTime.value = 0.445;
        const fb2 = ctx.createGain(); fb2.gain.value = 0.3;
        const wet = ctx.createGain(); wet.gain.value = 0.4;
        src.connect(lp); lp.connect(dest);
        lp.connect(delay); delay.connect(fb); fb.connect(delay);
        lp.connect(delay2); delay2.connect(fb2); fb2.connect(delay2);
        delay.connect(wet); delay2.connect(wet); wet.connect(dest);
      });
  }
}
