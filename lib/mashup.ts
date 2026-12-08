// Mashup Maker's engine, ported from the plan's greyscale prototype (per the
// MIT notice in the original: detection and mixing logic may be reused). Pure
// functions over decoded AudioBuffers; the React tool owns the DOM and state.

export const FREE_TRACK_SECONDS = 180; // Free plan: tracks up to 3 minutes each.

export type Detection = {
  bpm: number;
  key: string;
  seconds: number;
  sampleRate: number;
};

// --- Tempo detection: spectral-flux onset envelope + autocorrelation. ---

/** Iterative radix-2 FFT over re/im in place. */
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
      }
    }
  }
}

function corrCoef(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i]; }
  const top = n * sab - sa * sb;
  const bot = Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb));
  return bot === 0 ? 0 : top / bot;
}

function normMix(x: Float32Array): Float32Array {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  const mean = s / x.length;
  const d = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) d[i] = x[i] - mean;
  let rms = 0;
  for (let i = 0; i < d.length; i++) rms += d[i] * d[i];
  rms = Math.sqrt(rms / d.length) || 1;
  for (let i = 0; i < d.length; i++) d[i] /= rms;
  return d;
}

/** Autocorrelation of the onset envelope over the 30-200 BPM lag range,
 *  scored with its harmonics (half and quarter lag), then parabolic-refined
 *  and folded into the 70-180 BPM range a sung beat sits in. */
function env2Bpm(env: Float32Array, fps: number, beatsWindow: number): number {
  const win = Math.min(env.length, beatsWindow);
  const minLag = Math.round((60 * fps) / 200);
  const maxLag = Math.min(Math.round((60 * fps) / 60), Math.floor(win / 2));
  const r = new Map<number, number>();
  for (let lag = minLag; lag <= maxLag; lag++) {
    const a = env.subarray(0, win), b = env.subarray(lag, lag + win);
    r.set(lag, corrCoef(a, b));
  }
  const rl = (x: number) => {
    const i = Math.floor(x), fr = x - i;
    const ri = r.get(i) ?? 0;
    return fr === 0 ? ri : ri * (1 - fr) + (r.get(i + 1) ?? 0) * fr;
  };
  let best = minLag, bs = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const s = rl(lag) + 0.5 * rl(lag * 2) + 0.25 * rl(lag * 4);
    if (s > bs) { bs = s; best = lag; }
  }
  const y1 = rl(best - 1), y0 = rl(best), y2 = rl(best + 1);
  const den = y1 - 2 * y0 + y2;
  const off = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y1 - y2)) / den)) : 0;
  let bpm = (60 * fps) / (best + off);
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm /= 2;
  const cand = Math.round(bpm);
  if (cand >= 60 && cand <= 180 && Math.abs(bpm - cand) / cand < 0.02) return cand;
  return Math.round(bpm * 10) / 10;
}

/** Spectral-flux onset envelope, one frame per 10 ms: the positive change of
 *  the magnitude spectrum between frames, which fires on note onsets. */
function onsetEnvelope(buf: AudioBuffer): Float32Array {
  const data = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const N = 2048, hop = Math.round(sr / 100);
  const frames = Math.max(0, Math.floor((data.length - N) / hop));
  const flux = new Float32Array(frames);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const nBins = N / 2;
  let prev = new Float32Array(nBins);
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let f = 0; f < frames; f++) {
    const off = f * hop;
    for (let i = 0; i < N; i++) { re[i] = (data[off + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    let s = 0;
    for (let b = 0; b < nBins; b++) {
      const mag = Math.hypot(re[b], im[b]);
      const d = mag - prev[b];
      if (d > 0) s += d;
      prev[b] = mag;
    }
    flux[f] = s;
  }
  return flux;
}

/** Loudness of each pitch class over one-octave bands, correlated with a
 *  Krumhansl-Kessler key profile to name the key (prototype's chroma key). */
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

export function detectKeyFromChroma(chroma: Float32Array): string {
  const normalize = (p: number[]): Float32Array => {
    const mean = p.reduce((a, b) => a + b, 0) / p.length;
    const dev = p.map((x) => x - mean);
    const rms = Math.sqrt(dev.reduce((a, b) => a + b * b, 0) / dev.length) || 1;
    return new Float32Array(dev.map((x) => x / rms));
  };
  const chromaN = normalize(Array.from(chroma));
  const majorN = normalize(MAJOR);
  const minorN = normalize(MINOR);
  let best = 0, bestMajor = true, bestTon = 0;
  for (let t = 0; t < 12; t++) {
    const rotated = new Float32Array(chromaN.map((_, i) => chromaN[(i + t) % 12]));
    const rMaj = corrCoef(rotated, majorN);
    const rMin = corrCoef(rotated, minorN);
    if (rMaj > best) { best = rMaj; bestMajor = true; bestTon = t; }
    if (rMin > best) { best = rMin; bestMajor = false; bestTon = t; }
  }
  return `${NAMES[bestTon]} ${bestMajor ? "major" : "minor"}`;
}

/** Chroma (12 pitch classes) sampled from a few windowed slices. */
function chromaVector(buf: AudioBuffer): Float32Array {
  const ch = buf.getChannelData(0);
  const N = 4096;
  const cosTable: number[] = [];
  const step = 2 * Math.PI * 0.5 / N;
  for (let n = 0; n < N; n++) cosTable[n] = Math.cos((Math.PI * n) / N); // window only
  const pcs = new Float32Array(12);
  const slices = 12;
  const sliceLen = Math.floor((ch.length - N) / slices);
  const binHz = buf.sampleRate / N;
  for (let s = 0; s < slices; s++) {
    const start = s * sliceLen;
    if (start + N > ch.length) break;
    for (let pc = 0; pc < 12; pc++) {
      const f0 = 130.81 * Math.pow(2, pc / 12); // C3
      for (let oct = 0; oct < 3; oct++) {
        const freq = f0 * Math.pow(2, oct);
        const bin = Math.round(freq / binHz);
        if (bin < 2 || bin >= N / 2) continue;
        let re = 0, im = 0;
        for (let n = 0; n < N; n += 2) {
          const w = 0.5 - 0.5 * cosTable[n];
          const t = (2 * Math.PI * bin * n) / N;
          re += ch[start + n] * w * Math.cos(t);
          im -= ch[start + n] * w * Math.sin(t);
        }
        pcs[pc] += Math.sqrt(re * re + im * im);
      }
    }
  }
  return pcs;
}

export function detect(buf: AudioBuffer): Detection {
  const env = onsetEnvelope(buf);
  const beatsWindow = Math.min(env.length, 6000); // first 60 s at 100 fps
  const bpm = env2Bpm(env, 100, beatsWindow);
  const key = detectKeyFromChroma(chromaVector(buf));
  return { bpm: Math.round(bpm * 10) / 10, key, seconds: buf.duration, sampleRate: buf.sampleRate };
}

// --- Mixing: beat-aligned crossfade of A into B in an OfflineAudioContext. ---

export type MixOptions = {
  bpmA: number; bpmB: number;
  crossBeats: number; // crossfade length in beats
  trimSeconds: number; // each track is cut to this length
};

export type MixResult = { buffer: AudioBuffer; duration: number };

export async function mixTracks(
  a: AudioBuffer,
  b: AudioBuffer,
  opts: MixOptions,
): Promise<MixResult> {
  // Tempo ratio: pitch A so both tracks share B's grid (kept within ±8% so
  // vocals never chipmunk; beyond that the tracks are beat-cut instead).
  let ratio = opts.bpmB / opts.bpmA;
  if (ratio > 1.08 || ratio < 0.925) ratio = 1;
  const secA = Math.min(a.duration, opts.trimSeconds);
  const secB = Math.min(b.duration, opts.trimSeconds);
  const beatB = 60 / opts.bpmB;
  const crossSec = Math.min(opts.crossBeats * beatB, secA * 0.6, secB * 0.6);
  const soloSec = Math.max(secB - crossSec, beatB * 4);
  const total = secA * ratio + soloSec;
  const sr = a.sampleRate;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);

  const gainA = ctx.createGain();
  const gainB = ctx.createGain();
  const eq = ctx.createBiquadFilter();
  eq.type = "highshelf";
  eq.frequency.value = 3000;
  eq.gain.value = -3; // make room for B's vocal over A's tail
  gainA.connect(eq);
  eq.connect(ctx.destination);
  gainB.connect(ctx.destination);

  const srcA = ctx.createBufferSource();
  srcA.buffer = a;
  srcA.playbackRate.value = ratio;
  srcA.connect(gainA);
  const startA = ctx.currentTime;
  srcA.start(0, 0, secA);

  const srcB = ctx.createBufferSource();
  srcB.buffer = b;
  srcB.connect(gainB);
  const bStart = Math.max(secA * ratio - crossSec, 0);
  srcB.start(bStart, Math.max(secB - soloSec - crossSec, 0), soloSec + crossSec);

  // Crossfade: A out, B in, over the overlap.
  const fadeStart = bStart;
  const fadeEnd = bStart + crossSec;
  gainA.gain.setValueAtTime(0.9, startA);
  gainA.gain.setValueAtTime(0.9, Math.max(fadeStart, 0.01));
  gainA.gain.linearRampToValueAtTime(0, fadeEnd);
  gainB.gain.setValueAtTime(0, Math.max(fadeStart, 0.01));
  gainB.gain.linearRampToValueAtTime(0.95, fadeEnd);

  const buffer = await ctx.startRendering();
  return { buffer, duration: buffer.duration };
}

// --- MP3 encoding (free plan's 192 kbps export, per the pricing contract). ---
export async function bufToMp3(buf: AudioBuffer, kbps = 192): Promise<Blob> {
  const lame = (await import("@breezystack/lamejs")).default;
  const numCh = Math.min(buf.numberOfChannels, 2);
  const enc = new lame.Mp3Encoder(numCh, buf.sampleRate, kbps);
  const toInt16 = (f: Float32Array) => {
    const s = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) {
      const v = Math.max(-1, Math.min(1, f[i]));
      s[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    return s;
  };
  const chunks: Uint8Array[] = [];
  const left = toInt16(buf.getChannelData(0));
  const right = numCh > 1 ? toInt16(buf.getChannelData(1)) : null;
  const block = 1152;
  for (let i = 0, n = 0; i < left.length; i += block, n++) {
    const l = left.subarray(i, i + block);
    const r = right ? right.subarray(i, i + block) : undefined;
    const data = r ? enc.encodeBuffer(l, r) : enc.encodeBuffer(l);
    if (data.length) chunks.push(new Uint8Array(data));
    // Yield to the event loop regularly so the UI (play, seek) stays
    // responsive while the MP3 encodes in the background.
    if (n % 128 === 127) await new Promise((res) => setTimeout(res, 0));
  }
  const end = enc.flush();
  if (end.length) chunks.push(new Uint8Array(end));
  return new Blob(chunks as BlobPart[], { type: "audio/mpeg" });
}

// --- WAV encoding (prototype's bufToWav). ---
export function bufToWav(buf: AudioBuffer): Blob {
  const numCh = Math.min(buf.numberOfChannels, 2);
  const len = buf.length * numCh * 2 + 44;
  const out = new ArrayBuffer(len);
  const view = new DataView(out);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF");
  view.setUint32(4, len - 8, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, buf.sampleRate, true);
  view.setUint32(28, buf.sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, len - 44, true);
  let off = 44;
  const chans: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) chans.push(buf.getChannelData(c));
  for (let i = 0; i < buf.length; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = Math.max(-1, Math.min(1, chans[c][i]));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([out], { type: "audio/wav" });
}
