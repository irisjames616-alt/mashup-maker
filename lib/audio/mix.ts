// Tempo-matched blending of two decoded tracks, entirely offline in the page.
// Track A carries the arrangement; track B is resampled to A's tempo and
// crossfaded in over eight bars, then the master is peak-normalised.

import { yieldToUi } from "./util";

export type MixResult = {
  channels: Float32Array[];
  sampleRate: number;
  /** 0..1 envelope, one value per bucket, for the waveform drawing. */
  peaks: number[];
  durationSec: number;
};

const BARS_FOR_BLEND = 8;
const BEATS_PER_BAR = 4;

export function barSeconds(bpm: number): number {
  return (BARS_FOR_BLEND * BEATS_PER_BAR * 60) / Math.max(bpm, 40);
}

export async function blendTracks(
  a: AudioBuffer,
  b: AudioBuffer,
  bpmA: number,
  bpmB: number,
  onProgress?: (fraction: number) => void,
): Promise<MixResult> {
  const sampleRate = a.sampleRate;
  const minLength = Math.ceil(barSeconds(bpmA) * sampleRate);
  const length = Math.max(a.length, minLength);
  const secPerSample = 1 / sampleRate;
  const rate = bpmB / bpmA; // playback-rate factor that puts B on A's tempo

  // Crossfade windows, in samples. B rises out of silence from 35% in;
  // A sinks away over the last eight bars.
  const fadeInSec = Math.min(barSeconds(bpmA), length * secPerSample * 0.5);
  const fadeOutSec = Math.min(barSeconds(bpmA), length * secPerSample * 0.45);
  const fadeStart = Math.floor(length * 0.35);
  const fadeIn = Math.floor(fadeInSec * sampleRate);
  const fadeOutStart = Math.max(length - Math.floor(fadeOutSec * sampleRate), fadeStart + 1);

  const out = [new Float32Array(length), new Float32Array(length)];
  const leftA = a.getChannelData(0);
  const rightA = a.numberOfChannels > 1 ? a.getChannelData(1) : leftA;
  const leftB = b.getChannelData(0);
  const rightB = b.numberOfChannels > 1 ? b.getChannelData(1) : leftB;

  const CHUNK = Math.floor(sampleRate * 0.5);
  for (let start = 0; start < length; start += CHUNK) {
    const end = Math.min(start + CHUNK, length);
    for (let i = start; i < end; i++) {
      // cos² crossfade gains: equal loudness in the middle of the overlap.
      let ga = 1;
      if (i >= fadeOutStart) {
        const x = Math.min(1, (i - fadeOutStart) / Math.max(1, length - fadeOutStart));
        ga = Math.cos((x * Math.PI) / 2) ** 2;
      }
      let gb = 0;
      if (i >= fadeStart && i < fadeStart + fadeIn) {
        const x = Math.min(1, (i - fadeStart) / fadeIn);
        gb = Math.sin((x * Math.PI) / 2) ** 2;
      } else if (i >= fadeStart + fadeIn) {
        gb = 1;
      }
      const bi = i * rate;
      const bLeft = bi < b.length - 1 ? leftB[Math.floor(bi)] || 0 : 0;
      const bRight = bi < b.length - 1 ? rightB[Math.floor(bi)] || 0 : 0;
      out[0][i] = leftA[i] * ga + bLeft * gb;
      out[1][i] = rightA[i] * ga + bRight * gb;
    }
    onProgress?.((end / length) * 0.7);
    await yieldToUi();
  }

  // Peak-normalise the master to −0.5 dBFS so nothing clips.
  let peak = 0;
  for (const ch of out) {
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > peak) peak = v;
    }
  }
  const target = 0.95;
  const gain = peak > 1e-6 && peak > target ? target / peak : peak > 1e-6 && peak < 0.5 ? Math.min(target / peak, 4) : 1;
  if (gain !== 1) {
    for (const ch of out) {
      for (let i = 0; i < ch.length; i++) ch[i] *= gain;
    }
  }

  const peaks = computePeaks(out, 600);
  onProgress?.(1);
  return { channels: out, sampleRate, peaks, durationSec: length / sampleRate };
}

/** Down-sample a signal to `buckets` peak values for drawing a waveform. */
export function computePeaks(channels: Float32Array[], buckets: number): number[] {
  const length = channels[0].length;
  const peaks = new Array<number>(buckets).fill(0);
  const per = Math.max(1, Math.floor(length / buckets));
  for (let b = 0; b < buckets; b++) {
    const start = b * per;
    const end = Math.min(start + per, length);
    let max = 0;
    for (const ch of channels) {
      for (let i = start; i < end; i++) {
        const v = Math.abs(ch[i]);
        if (v > max) max = v;
      }
    }
    peaks[b] = max;
  }
  const top = Math.max(...peaks, 1e-6);
  return peaks.map((p) => p / top);
}
