import { colors, gutter } from "@/ui/theme";

// The drawings an account can put behind its whole profile page. They are the only backdrops: nothing is
// uploaded, so a profile can never carry someone else's code or artwork. All are on the manuscript tints and
// in the approved palette, kept faint so text over them stays readable; the keys are the ones the database
// accepts (profiles.backdrop, publishers.backdrop). A drawing is made for the size it has to fill (a phone, a
// wide window, a picker preview) and is the same every time for the same size.
export const BACKDROP_KEYS = ["stars", "books", "leaves", "waves", "pages", "endpaper"] as const;
export type BackdropKey = (typeof BACKDROP_KEYS)[number];

// shortcut: these two tints repeat the Library spine colours (library/parts.tsx), upgrade when the theme names them.
const ROSE = "#C9858F";
const PALE_GOLD = "#E6CF9A";

const BASES: Record<BackdropKey, string> = {
  stars: colors.goldSoft,
  books: colors.goldSoft,
  leaves: colors.surfaceMuted,
  waves: colors.goldSoft,
  pages: colors.goldSoft,
  endpaper: colors.surfaceMuted,
};

// A small repeatable sequence of numbers in [0, 1), so scattered shapes do not move between renders.
function random(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const n = (value: number) => Math.round(value * 10) / 10;

// The logo's four-point star, centred on (x, y) with radius r.
const star = (x: number, y: number, r: number, fill: string, opacity = 1) =>
  `<path transform="translate(${n(x)} ${n(y)}) scale(${n(r / 11)}) translate(-12 -12)" d="M12 1C13 8.5 15.5 11 23 12C15.5 13 13 15.5 12 23C11 15.5 8.5 13 1 12C8.5 11 11 8.5 12 1Z" fill="${fill}" opacity="${opacity}"/>`;

const leaf = (len: number, rot: number) =>
  `<path transform="rotate(${rot})" d="M0 0C${n(len * 0.3)} ${n(-len * 0.35)} ${n(len * 0.8)} ${n(-len * 0.3)} ${len} 0C${n(len * 0.8)} ${n(len * 0.3)} ${n(len * 0.3)} ${n(len * 0.35)} 0 0Z"/>`;

// A vine down one edge of the page, its leaves pointing in; `dir` is 1 on the left edge, -1 on the right.
function vine(x: number, height: number, dir: 1 | -1) {
  const step = 46;
  const fills = [ROSE, colors.gold, colors.burgundy];
  let stem = `M${x} -10`;
  let leaves = "";
  for (let i = 0, y = 0; y < height + step; i++, y += step) {
    const sx = x + Math.sin(i * 0.9) * 5 * dir;
    stem += ` L${n(sx)} ${y}`;
    const fill = fills[i % fills.length];
    const opacity = fill === colors.burgundy ? 0.4 : 0.75;
    const toward = dir === 1 ? 0 : 180;
    leaves += `<g transform="translate(${n(sx)} ${y})" fill="${fill}" opacity="${opacity}"><g transform="rotate(${toward})">${leaf(20, -34)}${leaf(17, 36)}</g></g>`;
  }
  return `<path d="${stem}" stroke="${colors.gold}" stroke-opacity="0.6" stroke-width="2" fill="none"/>${leaves}`;
}

// Single leaves dotted across the page, between the vines. Faint, so the text over them stays readable.
function scatter(width: number, height: number) {
  const next = random(11);
  const fills = [ROSE, colors.gold, colors.gold, colors.burgundy];
  let out = "";
  const count = Math.max(6, Math.round((width * height) / 9000));
  for (let i = 0; i < count; i++) {
    const fill = fills[i % fills.length];
    const x = gutter + next() * (width - 2 * gutter);
    out += `<g transform="translate(${n(x)} ${n(next() * height)}) rotate(${Math.round(next() * 360)})" fill="${fill}" opacity="${fill === colors.burgundy ? 0.2 : 0.38}">${leaf(12 + Math.round(next() * 6), 0)}</g>`;
  }
  return out;
}

// A loose sheet with a heading and lines of text.
function page(x: number, y: number, rot: number, w: number, h: number) {
  let lines = "";
  for (let i = 0; i < Math.floor((h - 26) / 10); i++) {
    lines += `<rect x="9" y="${24 + i * 10}" width="${i % 4 === 3 ? w * 0.4 : w - 18}" height="2" fill="${colors.ink}" opacity="0.22"/>`;
  }
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${rot})"><rect width="${w}" height="${h}" rx="3" fill="${colors.paper}" stroke="${colors.gold}" stroke-opacity="0.7"/><rect x="9" y="10" width="${n(w * 0.5)}" height="4" fill="${colors.burgundy}" opacity="0.7"/>${lines}</g>`;
}

// A small stack of three books lying flat, with a gold band on each spine.
function stack(x: number, y: number, fills: [string, string, string]) {
  const rows: [number, number, number][] = [[0, 24, 58], [6, 12, 46], [2, 0, 52]];
  return rows
    .map(([dx, dy, w], i) => `<rect x="${x + dx}" y="${y + dy}" width="${w}" height="12" rx="2" fill="${fills[i]}"/><rect x="${x + dx + 7}" y="${y + dy}" width="2" height="12" fill="${colors.gold}"/><rect x="${x + dx + w - 9}" y="${y + dy}" width="2" height="12" fill="${colors.gold}"/>`)
    .join("");
}

// Soft ripples: lines of waves, three to a band, in bands down the page.
function ripples(width: number, height: number) {
  const tints = [ROSE, colors.gold, colors.burgundy];
  const amp = 9;
  let out = "";
  for (let band = 0, top = 36; top < height + 60; band++, top += 150) {
    for (let line = 0; line < 3; line++) {
      const y = top + line * 14;
      out += `<path d="M0 ${y} C${n(width * 0.17)} ${y - amp} ${n(width * 0.33)} ${y + amp} ${n(width * 0.5)} ${y} S${n(width * 0.83)} ${y - amp} ${width} ${y}" stroke="${tints[(band + line) % 3]}" stroke-opacity="${line === 1 ? 0.34 : 0.24}" stroke-width="2" fill="none"/>`;
    }
  }
  return out;
}

// Gold diamonds with a dot or a small star where the lines cross, inside a thin gold border: a book's endpaper.
function lattice(width: number, height: number) {
  const step = 44;
  const span = width + height;
  let lines = "";
  let marks = "";
  for (let k = -Math.ceil(height / step); k <= Math.ceil(width / step); k++) {
    lines += `M${k * step} 0L${k * step + height} ${height}M${k * step} ${height}L${k * step + height} 0`;
  }
  for (let a = -Math.ceil(span / step); a <= Math.ceil(span / step); a++) {
    for (let b = 0; b <= Math.ceil(span / step); b++) {
      const x = ((a + b) * step) / 2;
      const y = ((b - a) * step) / 2;
      if (x < 8 || x > width - 8 || y < 8 || y > height - 8) continue;
      marks += (a + b) % 2 === 0 ? `<circle cx="${x}" cy="${y}" r="2.2" fill="${colors.burgundy}" opacity="0.28"/>` : star(x, y, 4.5, colors.gold, 0.6);
    }
  }
  return `<path d="${lines}" stroke="${colors.gold}" stroke-opacity="0.3" fill="none"/>${marks}<rect x="8" y="8" width="${width - 16}" height="${height - 16}" rx="6" fill="none" stroke="${colors.gold}" stroke-width="1.5" opacity="0.7"/>`;
}

const BODIES: Record<BackdropKey, (width: number, height: number) => string> = {
  stars(width, height) {
    const next = random(7);
    const fills = [colors.gold, colors.gold, colors.gold, ROSE, colors.burgundy];
    let out = "";
    const count = Math.max(8, Math.round((width * height) / 9000));
    for (let i = 0; i < count; i++) {
      const fill = fills[i % fills.length];
      const r = 3 + next() * 6;
      out += star(next() * width, next() * height, r, fill, fill === colors.burgundy ? 0.25 : 0.35 + next() * 0.35);
    }
    return out + star(30, 34, 15, colors.gold, 0.9) + star(width - 34, 52, 12, colors.gold, 0.85);
  },
  books(width, height) {
    const sets: [string, string, string][] = [[colors.burgundy, ROSE, colors.nightBurgundy], [colors.gold, colors.nightBurgundy, PALE_GOLD], [ROSE, colors.burgundy, colors.gold]];
    let out = "";
    for (let row = 0, y = 12; y < height; row++, y += 112) {
      for (let col = 0, x = (row % 2) * 80 - 20; x < width; col++, x += 160) {
        out += stack(x, y, sets[(row + col) % sets.length]) + star(x + 100, y + 20, 5, colors.gold, 0.7);
      }
    }
    return `<g opacity="0.3">${out}</g>`;
  },
  leaves: (width, height) => scatter(width, height) + vine(10, height, 1) + vine(width - 10, height, -1),
  waves: ripples,
  pages(width, height) {
    let out = "";
    for (let row = 0, y = 20; y < height; row++, y += 190) {
      for (let col = 0, x = (row % 2) * 95 + 14; x < width; col++, x += 190) {
        out += page(x, y, (row + col) % 2 === 0 ? -8 : 7, 64, 84);
      }
    }
    return `<g opacity="0.36">${out}</g>`;
  },
  endpaper: lattice,
};

// The drawing as an SVG document exactly `width` by `height` (a viewBox, so it scales to any box of that shape).
export function backdropSvg(key: BackdropKey, width: number, height: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${BASES[key]}"/>${BODIES[key](width, height)}</svg>`;
}
