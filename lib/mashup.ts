// Mashup Maker — audio analysis and mixing engine (pure functions, no DOM).
// Ported from the approved prototype's greyscale logic (plan home-draft), then
// hardened for real songs: spread chroma frames, Krumhansl key profiles,
// beat-phase alignment, equal-power crossfade.

export type TrackAnalysis = {
  bpm: number;
  key: string;      // "C major" / "F# minor"
  camelot: string;  // "8B" / "11A"
  duration: number; // seconds
};

const FPS = 100; // onset-envelope frames per second

/** Mono downmix of an AudioBuffer (or its first N seconds). */
export function monoDownmix(buffer: AudioBuffer, limitSeconds = Infinity): Float32Array {
  const total = Math.min(buffer.length, Math.ceil(buffer.sampleRate * limitSeconds));
  const out = new Float32Array(total);
  const ch = buffer.numberOfChannels;
  for (let c = 0; c < ch; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < total; i++) out[i] += data[i];
  }
  if (ch > 1) for (let i = 0; i < total; i++) out[i] /= ch;
  return out;
}

/** RMS onset envelope, then positive spectral flux over time. */
function onsetEnvelope(mono: Float32Array, sampleRate: number): Float32Array {
  const win = Math.max(1, Math.round(sampleRate / FPS));
  const frames = Math.floor(mono.length / win);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * win;
    for (let i = start; i < start + win; i++) sum += mono[i] * mono[i];
    env[f] = Math.sqrt(sum / win);
  }
  const flux = new Float32Array(frames);
  for (let f = 1; f < frames; f++) flux[f] = Math.max(0, env[f] - env[f - 1]);
  return flux;
}

/** Autocorrelation value of the flux at a lag (mean-centred). */
function acAt(flux: Float32Array, mean: number, lag: number): number {
  const n = flux.length;
  let r = 0;
  for (let i = 0; i + lag < n; i++) r += (flux[i] - mean) * (flux[i + lag] - mean);
  return r / (n - lag);
}

/** Detect BPM by autocorrelation of the onset flux, weighted toward 90–150. */
export function detectBPM(mono: Float32Array, sampleRate: number): number {
  const flux = onsetEnvelope(mono, sampleRate);
  const n = flux.length;
  const minLag = Math.max(2, Math.round((FPS * 60) / 200)); // 200 BPM
  const maxLag = Math.min(n - 1, Math.round((FPS * 60) / 60)); // 60 BPM
  let mean = 0;
  for (let i = 0; i < n; i++) mean += flux[i];
  mean /= Math.max(1, n);
  let best = -1, bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const r = acAt(flux, mean, lag);
    const bpm = (FPS * 60) / lag;
    const w = Math.exp(-Math.pow(Math.log2(bpm / 120) / 0.42, 2));
    const score = r * w;
    if (score > best) { best = score; bestLag = lag; }
  }
  if (bestLag < 0) return 120;
  let bpm = (FPS * 60) / bestLag;
  // Parabolic refinement on the three autocorrelation points around the peak.
  if (bestLag > minLag && bestLag < maxLag) {
    const a = acAt(flux, mean, bestLag - 1);
    const b = acAt(flux, mean, bestLag);
    const c = acAt(flux, mean, bestLag + 1);
    const denom = a - 2 * b + c;
    if (denom !== 0) {
      const shift = (0.5 * (a - c)) / denom;
      if (Math.abs(shift) < 1) bpm = (FPS * 60) / (bestLag + shift);
    }
  }
  // Fold into a sane 70–180 range.
  while (bpm > 180) bpm /= 2;
  while (bpm < 70) bpm *= 2;
  return Math.round(bpm * 10) / 10;
}

/** Where the beat grid sits: return the offset (seconds) of the strongest beat. */
export function beatPhase(mono: Float32Array, sampleRate: number, bpm: number): number {
  const flux = onsetEnvelope(mono, sampleRate);
  const beatDur = 60 / bpm;
  const beatFrames = beatDur * FPS;
  const steps = 16;
  let best = -1, bestPhase = 0;
  for (let s = 0; s < steps; s++) {
    const offset = (s / steps) * beatFrames;
    let score = 0;
    for (let idx = offset; idx < flux.length; idx += beatFrames) score += flux[Math.round(idx)] ?? 0;
    if (score > best) { best = score; bestPhase = (s / steps) * beatDur; }
  }
  return bestPhase;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
// Camelot codes by pitch-class index: C=8B … B=1B (majors), A minor=8A … (minors).
const MAJOR_CAMELOT = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
const MINOR_CAMELOT = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0, da = 0, dbv = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    dbv += (b[i] - mb) ** 2;
  }
  return num / (Math.sqrt(da * dbv) || 1);
}

/** Chroma via windowed Goertzel per pitch class per octave; per-octave normalised, log-compressed. */
export function detectKey(mono: Float32Array, sampleRate: number): { key: string; camelot: string } {
  const N = 8192;
  if (mono.length < N) return { key: "C major", camelot: "8B" };
  const framesWanted = 60;
  const hop = Math.max(N, Math.floor((mono.length - N) / framesWanted));
  const OCTAVES = [3, 4, 5, 6];
  const OCT_W = [0.5, 1, 0.8, 0.6];
  const octChroma = OCTAVES.map(() => new Float64Array(12));
  const hann = new Float64Array(N);
  for (let i = 0; i < N; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  // Per-bin angular frequency. The kernel is cos(2πk·i/N) — a function of the
  // sample index i — stepped with a rotation recurrence (4 mults per sample,
  // no trig in the inner loop).
  const bins: { o: number; pc: number; c: number; s: number }[] = [];
  for (let o = 0; o < OCTAVES.length; o++) {
    for (let pc = 0; pc < 12; pc++) {
      const freq = 440 * Math.pow(2, (OCTAVES[o] * 12 + pc - 69) / 12);
      const k = Math.round((freq * N) / sampleRate);
      const w = (2 * Math.PI * k) / N;
      bins.push({ o, pc, c: Math.cos(w), s: Math.sin(w) });
    }
  }
  let counted = 0;
  for (let start = 0; start + N <= mono.length; start += hop) {
    let energy = 0;
    for (let i = start; i < start + N; i += 4) energy += mono[i] * mono[i];
    if (energy / (N / 4) < 1e-7) continue; // skip silence
    counted++;
    const win = new Float64Array(N);
    for (let i = 0; i < N; i++) win[i] = mono[start + i] * hann[i];
    for (let b = 0; b < bins.length; b++) {
      const bin = bins[b];
      let re = 0, im = 0, cr = 1, ci = 0;
      for (let i = 0; i < N; i++) {
        const x = win[i];
        re += x * cr;
        im -= x * ci;
        const ncr = cr * bin.c - ci * bin.s;
        ci = cr * bin.s + ci * bin.c;
        cr = ncr;
      }
      octChroma[bin.o][bin.pc] += Math.hypot(re, im) * 2 / N;
    }
  }
  if (counted === 0) return { key: "C major", camelot: "8B" };
  const c = new Float64Array(12);
  for (let o = 0; o < OCTAVES.length; o++) {
    let sum = 0;
    for (let pc = 0; pc < 12; pc++) sum += octChroma[o][pc];
    if (sum > 0) for (let pc = 0; pc < 12; pc++) c[pc] += OCT_W[o] * (octChroma[o][pc] / sum);
  }
  const chroma = c;
  const total = chroma.reduce((s, v) => s + v, 0) || 1;
  // Diatonic-mass scoring: how much chroma energy sits inside the candidate
  // key's seven pitch classes, minus what falls outside, plus a tonic-weight
  // term that separates a major key from its relative minor (identical scale
  // sets — the tonic's own energy decides). Correlation with the Krumhansl
  // profiles stays in as a small tiebreak for noisy real-song chroma.
  const MAJOR_SET = [0, 2, 4, 5, 7, 9, 11];
  const MINOR_SET = [0, 2, 3, 5, 7, 8, 10];
  let best = -3, bestIdx = 0, bestMinor = false;
  for (let idx = 0; idx < 12; idx++) {
    const rot = (i: number) => chroma[(idx + i) % 12];
    const maj = corr(MAJOR_PROFILE, MAJOR_PROFILE.map((_, i) => chroma[(idx + i) % 12]));
    const min = corr(MINOR_PROFILE, MINOR_PROFILE.map((_, i) => chroma[(idx + i) % 12]));
    for (const minor of [false, true]) {
      const set = minor ? MINOR_SET : MAJOR_SET;
      let inside = 0;
      for (const step of set) inside += chroma[(idx + step) % 12];
      const outside = total - inside;
      const tonic = chroma[idx] / total;
      const score = (inside - outside) / total + 0.5 * tonic + 0.15 * (minor ? min : maj);
      if (score > best) { best = score; bestIdx = idx; bestMinor = minor; }
    }
  }
  const name = NOTE_NAMES[bestIdx] + (bestMinor ? " minor" : " major");
  const camelot = bestMinor ? MINOR_CAMELOT[bestIdx] : MAJOR_CAMELOT[bestIdx];
  return { key: name, camelot: `${camelot}${bestMinor ? "A" : "B"}` };
}

/** Analyze one decoded track. */
export function analyzeTrack(buffer: AudioBuffer): TrackAnalysis {
  const mono = monoDownmix(buffer);
  return {
    bpm: detectBPM(mono, buffer.sampleRate),
    ...detectKey(mono, buffer.sampleRate),
    duration: Math.round((buffer.length / buffer.sampleRate) * 10) / 10,
  };
}

export type MixOptions = {
  bpmA: number;
  bpmB: number;
  crossfade: number; // seconds
  phaseA: number;    // A's first-beat offset, seconds
  phaseB: number;    // B's first-beat offset (after stretching), seconds
};

/** Stretch B to A's tempo (playback-rate resample), then render the equal-power crossfade mix. */
export async function renderMashup(
  a: AudioBuffer,
  b: AudioBuffer,
  opts: MixOptions,
): Promise<AudioBuffer> {
  const rate = a.sampleRate;
  const ratio = opts.bpmA / opts.bpmB;
  let stretched = b;
  if (Math.abs(ratio - 1) > 1e-6) {
    const len = Math.ceil(b.length / ratio);
    const oc = new OfflineAudioContext(Math.max(2, b.numberOfChannels), len, rate);
    const src = oc.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = ratio;
    src.connect(oc.destination);
    src.start();
    stretched = await oc.startRendering();
  }
  // Mix: A plays to its end; B joins for the crossfade, then carries on.
  const join = a.duration - opts.crossfade;
  const bStart = Math.max(0, join - opts.phaseB);
  const totalSamples = Math.ceil((bStart + stretched.duration) * rate);
  const oc = new OfflineAudioContext(2, totalSamples, rate);
  const xfSamples = Math.min(
    Math.ceil(opts.crossfade * rate),
    Math.ceil(a.length),
  );
  const ga = oc.createGain();
  const gb = oc.createGain();
  const gainA = new Float32Array(xfSamples);
  const gainB = new Float32Array(xfSamples);
  for (let i = 0; i < xfSamples; i++) {
    const t = i / xfSamples; // 0..1 across the crossfade
    gainA[i] = Math.cos((t * Math.PI) / 2);
    gainB[i] = Math.sin((t * Math.PI) / 2);
  }
  ga.gain.setValueCurveAtTime(gainA, join, opts.crossfade);
  gb.gain.setValueAtTime(0, 0);
  gb.gain.setValueCurveAtTime(gainB, bStart, opts.crossfade);
  ga.connect(oc.destination);
  gb.connect(oc.destination);
  const sa = oc.createBufferSource();
  sa.buffer = a;
  sa.connect(ga);
  sa.start(0);
  const sb = oc.createBufferSource();
  sb.buffer = stretched;
  sb.connect(gb);
  sb.start(bStart);
  return oc.startRendering();
}

/** Encode an AudioBuffer as an MP3 file (lamejs), 192 kbps stereo. */
export async function encodeMp3(buffer: AudioBuffer): Promise<Blob> {
  const lame = (await import("@breezystack/lamejs")).default;
  const kbps = 192;
  const encoder = new lame.Mp3Encoder(2, buffer.sampleRate, kbps);
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const block = 1152;
  const chunks: BlobPart[] = [];
  const l16 = new Int16Array(block);
  const r16 = new Int16Array(block);
  for (let off = 0; off < buffer.length; off += block) {
    const n = Math.min(block, buffer.length - off);
    for (let i = 0; i < n; i++) {
      const l = Math.max(-1, Math.min(1, left[off + i]));
      const r = Math.max(-1, Math.min(1, right[off + i]));
      l16[i] = l < 0 ? l * 0x8000 : l * 0x7fff;
      r16[i] = r < 0 ? r * 0x8000 : r * 0x7fff;
    }
    const enc = encoder.encodeBuffer(
      l16.subarray(0, n) as unknown as Int16Array,
      r16.subarray(0, n) as unknown as Int16Array,
    );
    if (enc.length > 0) chunks.push(new Uint8Array(enc));
  }
  const end = encoder.flush();
  if (end.length > 0) chunks.push(new Uint8Array(end));
  return new Blob(chunks, { type: "audio/mpeg" });
}

/** Draw-ready peak envelope: RMS per pixel over the whole buffer (mono). */
export function peakEnvelope(buffer: AudioBuffer, pixels: number): Float32Array {
  const mono = monoDownmix(buffer);
  const out = new Float32Array(pixels);
  const per = Math.max(1, Math.floor(mono.length / pixels));
  for (let p = 0; p < pixels; p++) {
    const start = p * per;
    const end = Math.min(mono.length, start + per);
    let peak = 0;
    for (let i = start; i < end; i += 4) {
      const v = Math.abs(mono[i]);
      if (v > peak) peak = v;
    }
    out[p] = peak;
  }
  return out;
}
