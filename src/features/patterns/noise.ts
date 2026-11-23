// Noise context, reduced on the phone: each microphone buffer (PCM in memory) is turned into its energy
// and dropped at once; energies are pooled into ~1 s windows, each window becomes a level from its RMS in
// dBFS, and the session sends the most frequent level (or null). No samples are kept or sent.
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

const ORDER: NoiseLevel[] = ["quiet", "moderate", "loud"];

// sampleRate decides the window length: one window = about one second of samples.
export function createNoiseReducer(sampleRate: number) {
  let sum = 0;
  let samples = 0;
  const counts: Record<NoiseLevel, number> = { quiet: 0, moderate: 0, loud: 0 };
  const closeWindow = () => {
    if (samples === 0) return;
    counts[levelFor(dbfs(Math.sqrt(sum / samples)))] += 1;
    sum = 0;
    samples = 0;
  };
  return {
    // The buffer is read once here and not kept.
    add(buffer: PcmBuffer) {
      sum += energy(buffer);
      samples += buffer.length;
      if (samples >= sampleRate) closeWindow();
    },
    // The most frequent level over whole windows; a tie goes to the quieter level. null without a window.
    result(): NoiseLevel | null {
      let best: NoiseLevel | null = null;
      for (const level of ORDER) if (counts[level] > 0 && (best === null || counts[level] > counts[best])) best = level;
      return best;
    },
  };
}
