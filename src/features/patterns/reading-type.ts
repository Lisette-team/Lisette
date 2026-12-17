import { isTablet } from "@/features/gaze/calibration";

export type ReadingType = { fontSize: number; lineHeight: number; gap: number; maxWidth: number };

// The full-screen reader's type (S-53). A tablet (shortest side 600 dp or more, either way up) gets larger
// text and wider paragraph gaps: easier to read at arm's length, and paragraphs tall enough for the front
// camera to tell apart (2026-12-03: at phone sizes two paragraphs filled at once). The column stays a
// comfortable line long.
export function readingType(width: number, height: number): ReadingType {
  return isTablet(width, height) ? { fontSize: 22, lineHeight: 36, gap: 14, maxWidth: 680 } : { fontSize: 17, lineHeight: 27, gap: 8, maxWidth: 560 };
}
