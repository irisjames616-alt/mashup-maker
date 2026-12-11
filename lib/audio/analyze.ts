// Tempo (BPM) and musical-key detection, computed from the decoded audio
// itself. Everything runs in the visitor's browser tab; nothing is uploaded.

export type KeyResult = {
  /** e.g. "C major" */
  label: string;
  /** Camelot code, e.g. "8B" */
  camelot: string;
  /** false when the audio was too quiet or uniform to read a key from */
  confident: boolean;
};

export type TrackAnalysis = {
  bpm: number;
  bpmConfident: boolean;
  key: KeyResult;
};

const NOTE_NAMES = ["C", "C♯/D♭", "D", "D♯/E♭", "E", "F", "F♯/G♭", "G", "G♯/A♭", "A", "A♯/B♭", "B"] as const;

// Camelot codes: major keys end in B, minor keys in A, running clockwise from 8B = C major.
const MAJOR_CAMELOT = ["8B", "9B", "10B", "11B", "12B", "1B", "2B", "3B", "4B", "5B", "6B", "7B"];
const MINOR_CAMELOT = ["5A", "12A", "7A", "2A", "9A", "4A", "11A", "6A", "1A", "8A", "3A", "10A"]; // tonic pitch class → code (C minor 5A … B minor 10A)

// Krumhansl–Schmuckler key profiles.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function monoDownmix(buffer: AudioBuffer): Float32Array {
  const length = buffer.length;
  const out = new Float32Array(length);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) out[i] += data[i];
  }
  if (channels > 1) for (let i = 0; i < length; i++) out[i] /= channels;
  return out;
}

/** Peak tempo in beats per minute from an onset-energy autocorrelation. */
function detectBpm(mono: Float32Array, sampleRate: number): { bpm: number; confident: boolean } {
  // Analyse at most the first ~2 minutes; tempo does not change after that.
  const maxSamples = Math.min(mono.length, Math.floor(sampleRate * 120));
  const hop = 512;
  const frames = Math.floor(maxSamples / hop);
  if (frames < 8) return { bpm: 120, confident: false };

  // Onset strength: positive change of short-window RMS energy.
  const win = 1024;
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * hop;
    for (let i = start; i < start + win && i < maxSamples; i++) sum += mono[i] * mono[i];
    energy[f] = Math.sqrt(sum / win);
  }
  const flux = new Float32Array(frames);
  for (let f = 1; f < frames; f++) flux[f] = Math.max(0, energy[f] - energy[f - 1]);
  let mean = 0;
  for (let f = 0; f < frames; f++) mean += flux[f];
  mean /= frames;
  if (mean <= 1e-6) return { bpm: 120, confident: false };
  for (let f = 0; f < frames; f++) flux[f] -= mean;

  const hopTime = hop / sampleRate;
  const minBpm = 60;
  const maxBpm = 180;
  const minLag = Math.max(1, Math.floor(60 / maxBpm / hopTime));
  const maxLag = Math.min(frames - 1, Math.ceil(60 / minBpm / hopTime));
  let bestLag = -1;
  let bestScore = 0;
  let total = 0;
  let count = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let f = 0; f + lag < frames; f++) sum += flux[f] * flux[f + lag];
    const score = sum / (frames - lag);
    total += score;
    count++;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || count === 0) return { bpm: 120, confident: false };
  const avgScore = total / count;
  const confident = bestScore > avgScore * 1.25;
  let bpm = 60 / (bestLag * hopTime);
  // Prefer the 70–150 window by folding obvious half/double tempos.
  while (bpm < 70) bpm *= 2;
  while (bpm > 150) bpm /= 2;
  return { bpm: Math.round(bpm * 10) / 10, confident };
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  const den = Math.sqrt(da * db);
  return den < 1e-12 ? 0 : num / den;
}

function detectKey(mono: Float32Array, sampleRate: number): KeyResult {
  const size = 8192;
  const analysed = Math.min(mono.length, Math.floor(sampleRate * 90));
  const chroma = new Array<number>(12).fill(0);
  let framesUsed = 0;
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  for (let start = 0; start + size <= analysed; start += size) {
    // Hann window
    for (let i = 0; i < size; i++) {
      re[i] = mono[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
      im[i] = 0;
    }
    transform(re, im);
    framesUsed++;
    for (let bin = 1; bin < size / 2; bin++) {
      const magnitude = Math.hypot(re[bin], im[bin]);
      if (magnitude < 1e-4) continue;
      const freq = (bin * sampleRate) / size;
      if (freq < 60 || freq > 2200) continue;
      const midi = 69 + 12 * Math.log2(freq / 440);
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      // Bass-weighted chroma: each octave above middle C counts half as
      // much. Chord roots and the tonal centre live in the low register, so
      // a loud high melody no longer outweighs the underlying harmony.
      const octave = Math.max(0, Math.log2(freq / 261.63));
      chroma[pc] += magnitude * Math.pow(2, -octave);
    }
  }
  if (framesUsed === 0) return { label: "C major", camelot: "8B", confident: false };
  const max = Math.max(...chroma);
  const spread = max / (Math.min(...chroma) + 1e-9);
  let bestCorr = -2;
  let bestMinor = false;
  let bestPc = 0;
  for (let pc = 0; pc < 12; pc++) {
    const rotated: number[] = [];
    const rotatedMinor: number[] = [];
    for (let i = 0; i < 12; i++) {
      rotated.push(chroma[(pc + i) % 12]);
      rotatedMinor.push(chroma[(pc + i) % 12]);
    }
    const maj = pearson(rotated, MAJOR_PROFILE);
    const min = pearson(rotatedMinor, MINOR_PROFILE);
    if (maj > bestCorr) {
      bestCorr = maj;
      bestMinor = false;
      bestPc = pc;
    }
    if (min > bestCorr) {
      bestCorr = min;
      bestMinor = true;
      bestPc = pc;
    }
  }
  const confident = bestCorr > 0.5 && spread > 1.6;
  if (!confident) return { label: "C major", camelot: "8B", confident: false };
  const camelot = bestMinor ? MINOR_CAMELOT[bestPc] : MAJOR_CAMELOT[bestPc];
  return {
    label: `${NOTE_NAMES[bestPc]} ${bestMinor ? "minor" : "major"}`,
    camelot,
    confident: true,
  };
}

/** In-place radix-2 complex FFT. Length must be a power of two. */
function transform(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n <= 1 || (n & (n - 1)) !== 0) return;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    const half = len >> 1;
    for (let start = 0; start < n; start += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < half; k++) {
        const aIndex = start + k;
        const bIndex = aIndex + half;
        const tRe = re[bIndex] * curRe - im[bIndex] * curIm;
        const tIm = re[bIndex] * curIm + im[bIndex] * curRe;
        re[bIndex] = re[aIndex] - tRe;
        im[bIndex] = im[aIndex] - tIm;
        re[aIndex] += tRe;
        im[aIndex] += tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

/** Decode-level analysis of one track: tempo and key, read from its own samples. */
export function analyzeTrack(buffer: AudioBuffer): TrackAnalysis {
  const mono = monoDownmix(buffer);
  const bpm = detectBpm(mono, buffer.sampleRate);
  const key = detectKey(mono, buffer.sampleRate);
  return { bpm: bpm.bpm, bpmConfident: bpm.confident, key };
}
