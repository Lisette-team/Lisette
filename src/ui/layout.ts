import { useWindowDimensions } from "react-native";

import { contentMaxWidth, gutter } from "./theme";

// From this width (web, tablets in landscape) the app uses the v6 web layout: the left sidebar
// instead of the bottom bar, and wide screens of their own where the designs have them (S-60 web).
export const wideBreakpoint = 960;
// A tablet: the shortest side, so it holds either way up (the same rule as the gaze calibration).
export const tabletMinSide = 600;
const tabletColumn = { maxWidth: 840, gutter: 32 };

export function useWide(): boolean {
  return useWindowDimensions().width >= wideBreakpoint;
}

// The content column: the phone's 480 dp, or on a tablet a column that uses its width (2026-12-03: the
// phone column left wide empty margins on a tablet).
export function columnFor(width: number, height: number): { maxWidth: number; gutter: number } {
  return Math.min(width, height) >= tabletMinSide ? tabletColumn : { maxWidth: contentMaxWidth, gutter };
}

// The column as a style to lay over a screen's own column style.
export function useColumn(): { maxWidth: number; paddingHorizontal: number } {
  const { width, height } = useWindowDimensions();
  const column = columnFor(width, height);
  return { maxWidth: column.maxWidth, paddingHorizontal: column.gutter };
}
