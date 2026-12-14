/**
 * Lightweight pitch analysis for uploaded/recorded voice samples.
 * Uses a normalized autocorrelation over 2048-sample frames and returns
 * the median fundamental frequency of voiced frames.
 */

export type PitchAnalysis = {
  avgPitch: number;   // Hz, median of voiced frames
  lowPitch: number;   // 10th percentile
  highPitch: number;  // 90th percentile
  pitchRange: number; // p90 - p10
  voicedRatio: number; // share of frames that were voiced
};

function autoCorrelate(frame: Float32Array, sampleRate: number): number {
  const size = frame.length;
  let rms = 0;
  for (let i = 0; i < size; i++) rms += frame[i] * frame[i];
  rms = Math.sqrt(rms / size);
  if (rms < 0.015) return -1; // unvoiced / silence

  const minFreq = 70;
  const maxFreq = 500;
  const minLag = Math.floor(sampleRate / maxFreq);
  const maxLag = Math.min(Math.floor(sampleRate / minFreq), size - 1);

  let bestLag = -1;
  let bestCorr = -Infinity;
  const corr = new Float32Array(maxLag + 1);

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < size - lag; i++) sum += frame[i] * frame[i + lag];
    // normalize by energy of the lagged window
    let energy = 0;
    for (let i = 0; i < size - lag; i++) energy += frame[i + lag] * frame[i + lag];
    const norm = energy > 0 ? sum / Math.sqrt((rms * rms * size) * energy) : 0;
    corr[lag] = norm;
    if (norm > bestCorr) {
      bestCorr = norm;
      bestLag = lag;
    }
  }
  if (bestLag === -1 || bestCorr < 0.35) return -1;

  // parabolic interpolation around the peak for sub-sample accuracy
  const x0 = corr[bestLag - 1] ?? bestCorr;
  const x1 = bestCorr;
  const x2 = corr[bestLag + 1] ?? bestCorr;
  const denom = x0 - 2 * x1 + x2;
  const shift = denom !== 0 ? (0.5 * (x0 - x2)) / denom : 0;
  const refinedLag = bestLag + shift;
  return sampleRate / refinedLag;
}

export function analyzePitch(buffer: AudioBuffer): PitchAnalysis {
  const sampleRate = buffer.sampleRate;
  // downmix to mono
  const channels = buffer.numberOfChannels;
  const length = buffer.length;
  const mono = new Float32Array(length);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += data[i] / channels;
  }

  const frameSize = 2048;
  const hop = Math.floor(sampleRate * 0.05); // 50ms hop
  const pitches: number[] = [];
  let frames = 0;

  for (let start = 0; start + frameSize <= length; start += hop) {
    frames++;
    const freq = autoCorrelate(mono.subarray(start, start + frameSize), sampleRate);
    if (freq > 0) pitches.push(freq);
  }

  if (pitches.length === 0) {
    return { avgPitch: 190, lowPitch: 150, highPitch: 230, pitchRange: 80, voicedRatio: 0 };
  }

  pitches.sort((a, b) => a - b);
  const pct = (p: number) => pitches[Math.min(pitches.length - 1, Math.floor((p / 100) * pitches.length))];
  const median = pitches[Math.floor(pitches.length / 2)];
  const low = pct(10);
  const high = pct(90);

  return {
    avgPitch: Math.round(median),
    lowPitch: Math.round(low),
    highPitch: Math.round(high),
    pitchRange: Math.round(high - low),
    voicedRatio: pitches.length / Math.max(1, frames),
  };
}
