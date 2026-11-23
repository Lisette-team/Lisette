import { colors } from "@/ui/theme";

import type { SegmentPattern } from "./api";

// A single hue from Paper to Burgundy (brand/identity.md): Burgundy at rising opacity over the Paper card,
// always next to text labels. No other colours, no scores.
const ALPHA = ["", "1A", "33", "4D"] as const;

export function shadeColor(shade: number): string {
  const level = Math.max(0, Math.min(3, Math.round(shade)));
  return level === 0 ? "transparent" : `${colors.burgundy}${ALPHA[level]}`;
}

export type PatternLabel = "lingered" | "reread" | "stopped";

// A paragraph is labelled when it holds the most reading time, or when at least a quarter of the
// included readers came back to it or stopped there.
const LABEL_SHARE = 0.25;

export function segmentLabels(pattern: SegmentPattern): PatternLabel[] {
  const labels: PatternLabel[] = [];
  if (pattern.shade >= 3) labels.push("lingered");
  if (pattern.reread >= LABEL_SHARE) labels.push("reread");
  if (pattern.stopped >= LABEL_SHARE) labels.push("stopped");
  return labels;
}
