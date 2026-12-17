import { colors } from "@/ui/theme";

// Five steps of a single hue from Paper to Burgundy (brand/identity.md): Burgundy at rising opacity over
// the Paper card, always next to text labels. Step 0 is plain Paper. No other colours, no scores.
const ALPHA = ["", "17", "2E", "45", "5C"] as const;

export type Layer = "linger" | "reread" | "stop";
export const LAYERS: Layer[] = ["linger", "reread", "stop"];

export function shadeColor(step: number | null): string {
  if (step === null) return "transparent";
  const level = Math.max(0, Math.min(4, Math.round(step)));
  return level === 0 ? "transparent" : `${colors.burgundy}${ALPHA[level]}`;
}

// Every step has its own words (brand/voice.md: reading patterns, never quality or a score). The keys are
// in the `patterns` group: lingerStep0..4, rereadStep0..4, stopStep0..4.
export function stepLabelKey(layer: Layer, step: number): string {
  return `patterns.${layer}Step${Math.max(0, Math.min(4, Math.round(step)))}`;
}

// A second signal besides the shade: a solid Burgundy bar beside the paragraph that grows with the step
// (0 = no bar), so the steps stay apart for readers who cannot tell the shades.
export function barWidth(step: number | null): number {
  if (step === null) return 0;
  return Math.max(0, Math.min(4, Math.round(step))) * 3;
}
