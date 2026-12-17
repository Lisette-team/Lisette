// Approved palette and typefaces from brand/brand.yaml (approved 2026-10-17).
// Muted and line tones are working values from docs/design/tokens.json.
export const colors = {
  burgundy: "#7A2233",
  gold: "#C99A4E",
  paper: "#F6EFE3",
  ink: "#2E1F1A",
  nightBurgundy: "#3A121C",
  inkMuted: "#6A5D56",
  line: "#9C8D80",
  field: "#FCF8F1",
  surfaceMuted: "#EFE6D8",
  // v6 working tones (docs/design/tokens.json), not approved palette entries.
  hairline: "#E0D4C2",
  pressed: "#E5D9C6",
  shadow: "#2E1F1A24",
  onBurgundy: "#FFFFFF",
  // v6 working tokens (docs/design/tokens.json): cards, fine separators, active and warm backgrounds.
  surface: "#FCF8F1",
  lineSoft: "#E0D4C2",
  primarySoft: "#F1DFE0",
  goldSoft: "#F3E6CC",
  scrim: "#2E1F1A80",
} as const;

// v6 avatar and cover tints.
export const tints = ["#E9CFD3", "#EFD9AE", "#EADCC2", "#DCD2CB"] as const;

export const fonts = {
  heading: "Newsreader_600SemiBold",
  headingItalic: "Newsreader_400Regular_Italic",
  reading: "Literata_400Regular",
  ui: "Inter_400Regular",
  uiMedium: "Inter_500Medium",
  uiSemiBold: "Inter_600SemiBold",
} as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { field: 12, card: 20, sheet: 24, pill: 999 } as const;

// Side margin of every screen, from v6.
export const gutter = 20;

// Content column width on tablets and web, so actions never stretch or clip.
export const contentMaxWidth = 480;
// Wide screens (v6 web): text is read in a centred column; lists, tables and two panes use the page.
export const readingMaxWidth = 680;
export const pageMaxWidth = 1400;
export const formMaxWidth = 920;
// The laptop layout (960 px up): a tinted frame holds the sidebar and the work sits on a paler sheet.
// Controls are sized for a pointer, not a thumb. Working tones, not approved palette entries.
export const desk = {
  frame: "#EBE1CF",
  active: "#DDD0BA",
  rule: "#EDE4D5",
  edge: "#DFD3C0",
  control: "#CBBBA6",
  radius: 8,
  sheetRadius: 14,
  height: 34,
  header: 60,
  pad: 28,
} as const;
