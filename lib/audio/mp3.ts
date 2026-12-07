// MP3 encoding of the finished mix at 192 kbps with @breezystack/lamejs,
// chunked so the page keeps painting and the progress bar keeps moving.

import { yieldToUi } from "./util";

type LameEncoder = {
  encodeBuffer(left: Int16Array, right: Int16Array): Uint8Array;
  flush(): Uint8Array;
};

type LameModule = {
  Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => LameEncoder;
};

function toInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export async function encodeMp3(
  channels: Float32Array[],
  sampleRate: number,
  kbps: number,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const lame = (await import("@breezystack/lamejs")) as unknown as LameModule;
  const encoder = new lame.Mp3Encoder(2, sampleRate, kbps);
  const left = toInt16(channels[0]);
  const right = toInt16(channels[1] ?? channels[0]);
  const blockSize = 1152 * 100;
  const parts: BlobPart[] = [];
  for (let i = 0; i < left.length; i += blockSize) {
    const chunk = encoder.encodeBuffer(
      left.subarray(i, Math.min(i + blockSize, left.length)),
      right.subarray(i, Math.min(i + blockSize, right.length)),
    );
    if (chunk.length > 0) parts.push(new Uint8Array(chunk));
    onProgress?.(0.7 + 0.28 * Math.min(1, (i + blockSize) / left.length));
    await yieldToUi();
  }
  const rest = encoder.flush();
  if (rest.length > 0) parts.push(new Uint8Array(rest));
  onProgress?.(1);
  return new Blob(parts, { type: "audio/mpeg" });
}
