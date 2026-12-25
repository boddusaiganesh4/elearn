/** How loud a voice is, 20 times a second from 0 to 1. The waves and the bars on the screen move with it. */
export const RATE = 20;

/** Before a recording has been measured, and for the phone's own voice: a shape like speech, one bump for each word. */
export function guessLevels(text: string, seconds: number): number[] {
  const words = text.match(/\S+/g) ?? [];
  const shape = words.flatMap((w, k) => {
    const n = Math.round(3 + w.length * 1.15);
    return Array.from({ length: n }, (_, i) => (i === n - 1 ? 0.1 : Math.sin(((i + 0.6) / n) * Math.PI) * (0.62 + 0.38 * Math.abs(Math.sin(k * 2.3 + w.length)))));
  });
  const length = Math.max(1, Math.round(seconds * RATE));
  return Array.from({ length }, (_, i) => shape[Math.floor((i / length) * shape.length)] ?? 0);
}

/** The loudness of a sound's samples. */
export function levelsOf(samples: Float32Array, sampleRate: number): number[] {
  const size = Math.max(1, Math.floor(sampleRate / RATE));
  const out: number[] = [];
  for (let at = 0; at < samples.length; at += size) {
    let sum = 0;
    const end = Math.min(samples.length, at + size);
    for (let i = at; i < end; i++) sum += samples[i] * samples[i];
    out.push(Math.sqrt(sum / (end - at)));
  }
  const loudest = Math.max(...out, 0.0001);
  return out.map((v) => Math.min(1, (v / loudest) ** 0.8));
}

let context: OfflineAudioContext | null = null;
export async function measure(bytes: ArrayBuffer): Promise<number[] | null> {
  try {
    context ??= new OfflineAudioContext(1, 1, 16000);
    // decodeAudioData empties the buffer it is given.
    const sound = await context.decodeAudioData(bytes.slice(0));
    return levelsOf(sound.getChannelData(0), sound.sampleRate);
  } catch {
    return null; // the guess stays
  }
}
