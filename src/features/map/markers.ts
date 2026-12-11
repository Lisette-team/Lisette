import { SPARKLES, sparklePath } from "@/ui/frame-ornaments";
import { colors } from "@/ui/theme";

import type { MapItem } from "./types";

export const MARKER_SIZE = 28;

// The logo's four-point star (STAR in frame-ornaments) and the map-pin icon (docs/design/assets/icons/map-pin.svg).
const STAR_PATH = "M12 1C13 8.5 15.5 11 23 12C15.5 13 13 15.5 12 23C11 15.5 8.5 13 1 12C8.5 11 11 8.5 12 1Z";
const PIN_PATH = "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z";

function shape(item: MapItem): string {
  if (item.kind === "discovery") {
    // Solid gold while it is still a surprise, an open gold outline once the reader has it.
    return item.unlocked
      ? `<path d="${STAR_PATH}" fill="${colors.paper}" stroke="${colors.gold}" stroke-width="2" stroke-linejoin="round"/>`
      : `<path d="${STAR_PATH}" fill="${colors.gold}" stroke="${colors.paper}" stroke-width="1.5" stroke-linejoin="round"/>`;
  }
  if (item.cancelled) {
    return `<g opacity="0.7"><path d="${PIN_PATH}" fill="${colors.surfaceMuted}" stroke="${colors.line}" stroke-width="1.75"/><line x1="6" y1="16" x2="18" y2="4" stroke="${colors.line}" stroke-width="1.75" stroke-linecap="round"/></g>`;
  }
  // Filled for someone the person follows, outlined otherwise (the v6 legend); the list says it in words too.
  const [fill, dot] = item.followed ? [colors.burgundy, colors.paper] : [colors.paper, colors.burgundy];
  return `<path d="${PIN_PATH}" fill="${fill}" stroke="${colors.burgundy}" stroke-width="1.75" stroke-linejoin="round"/><circle cx="12" cy="9.5" r="2.5" fill="${dot}"/>`;
}

// One marker as SVG markup for the web map. A selected one is drawn larger, inside the tab bar's gold sparkles.
export function markerSvg(item: MapItem, selected: boolean): string {
  const attrs = `${item.cancelled ? ' data-cancelled="true"' : ""}${selected ? ' data-selected="true"' : ""}`;
  if (!selected) return `<svg xmlns="http://www.w3.org/2000/svg" width="${MARKER_SIZE}" height="${MARKER_SIZE}" viewBox="0 0 24 24"${attrs}>${shape(item)}</svg>`;
  const sparkles = SPARKLES.map((s) => `<path d="${sparklePath(s)}" fill="${colors.gold}"/>`).join("");
  // The 24-unit shape sits at the centre of a 64-unit box, like the tab bar's sparkles around an icon.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="-32 -32 64 64"${attrs}>${sparkles}<g transform="translate(-14 -14) scale(1.1667)">${shape(item)}</g></svg>`;
}

const BOOK_GLYPH = '<path d="M12 7c-1.5-1.5-4-2-7-2v11c3 0 5.5.5 7 2 1.5-1.5 4-2 7-2V5c-3 0-5.5.5-7 2zM12 7v11" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>';
const CUP_GLYPH = '<path d="M5.5 9h9v4.5a4 4 0 0 1-4 4h-1a4 4 0 0 1-4-4V9zM14.5 10.5h1.5a2 2 0 0 1 0 4h-1.5M8 5.5v1.5M11 5.5v1.5" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>';

// The badge a literary place wears on the map: Burgundy with a Gold book, or Gold with a Burgundy cup.
export function placeBadgeSvg(kind: "book" | "cafe"): string {
  const [bg, ink, glyph] = kind === "book" ? [colors.burgundy, colors.gold, BOOK_GLYPH] : [colors.gold, colors.burgundy, CUP_GLYPH];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${bg}" stroke="${colors.paper}" stroke-width="1.5"/><g transform="translate(4.8 4.8) scale(0.6)" stroke="${ink}">${glyph}</g></svg>`;
}
