// Noise context, reduced on the phone: each microphone buffer (PCM in memory) is turned into its energy
// and dropped at once; energies are pooled into ~1 s windows, each window becomes a level from its RMS in
// dBFS and a level; each page keeps its most frequent level (or null). No samples are kept or sent.
export type NoiseLevel = "quiet" | "moderate" | "loud";
export type PcmBuffer = Float32Array | Int16Array;

// Provisional bands in dBFS (0 = full scale). Microphone gain differs by phone, so these need calibrating
// on the test devices (docs/technical/reading-context.md): below `moderate` is quiet, from `loud` up is loud.
export const NOISE_BANDS_DBFS = { moderate: -50, loud: -30 } as const;
// Silence would be minus infinity; clamp so a window of zeros is simply quiet.
const FLOOR_DBFS = -120;

// Sum of squares of one buffer, with Int16 samples scaled to [-1, 1].
function energy(buffer: PcmBuffer): number {
  const scale = buffer instanceof Int16Array ? 1 / 32768 : 1;
  let sum = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const sample = buffer[i] * scale;
    sum += sample * sample;
  }
  return sum;
}

export function dbfs(rms: number): number {
  return rms > 0 ? Math.max(FLOOR_DBFS, 20 * Math.log10(rms)) : FLOOR_DBFS;
}

export function levelFor(dbfsValue: number): NoiseLevel {
  if (dbfsValue >= NOISE_BANDS_DBFS.loud) return "loud";
  if (dbfsValue >= NOISE_BANDS_DBFS.moderate) return "moderate";
  return "quiet";
}

// sampleRate decides the window length: one window = about one second of samples. The reader samples
// latest() once a second, so each page keeps its dominant level (see tracker.ts).
export function createNoiseReducer(sampleRate: number) {
  let sum = 0;
  let samples = 0;
  let latest: NoiseLevel | null = null;
  return {
    // The buffer is read once here and not kept.
    add(buffer: PcmBuffer) {
      sum += energy(buffer);
      samples += buffer.length;
      if (samples < sampleRate) return;
      latest = levelFor(dbfs(Math.sqrt(sum / samples)));
      sum = 0;
      samples = 0;
    },
    // The level of the last whole second, or null before the first one.
    latest(): NoiseLevel | null {
      return latest;
    },
  };
}
