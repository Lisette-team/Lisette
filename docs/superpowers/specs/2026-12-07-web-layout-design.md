# Wide layout for laptop web and landscape tablet

## Why
The app puts every screen in a 480 px column (`contentMaxWidth`, `src/ui/theme.ts`). On a laptop it looks like a phone with a side menu. Publishers and administrators work mostly on a laptop.

## Goal
At widths of 960 px and more (`useWide`), screens use the space and behave like desktop pages, following the approved v6 web designs in `docs/design/screens/*-web.png`.

## Not goals
- No change below 960 px: the phone and portrait tablet stay exactly as they are.
- No new features, data or permissions. No new palette, fonts or navigation entries.
- No redesign away from v6.

## Approaches
- **A (chosen): follow the existing v6 web designs** and extend their patterns to screens without one. Keeps the identity; much less work.
- B: a new design from mockups. Rejected: slower and departs from the settled identity.

## Page templates (shared, in `src/ui/`)
1. **List and detail:** list column beside the selected item's detail. The selection is in the URL, so back and reload work. Designs: S-20, S-90, S-41.
2. **Table:** filters above a full-width table with real column headers, row selection and bulk actions. Designs: S-40, S-44.
3. **Reading column:** a centred column for text (feed, post, excerpt, settings and forms), with an optional side panel. Line length stays about 60 to 75 characters.

Screens pick a template; they do not write their own wide layout.

## Desktop behaviour
- Hover and visible keyboard focus on every control; logical tab order; Enter submits; Escape closes dialogs.
- Actions sit next to the content they act on, not pinned across the window bottom.
- Bottom sheets become centred dialogs.
- Fields, buttons and images have a maximum width.
- Empty, loading and error states fit their pane.
- Resizing across 960 px keeps the current screen and typed text.

## Order of work
1. Templates and desktop behaviour in `src/ui/`.
2. Publisher and admin: S-40, S-41, S-42, S-43, S-44, S-14, S-90.
3. Writer: S-20, S-28, S-57, composer.
4. Reader: home, discover, library (S-60), post, excerpt reader, profiles, settings, sign-in screens.

Each step is checked in a browser at 1440×900 and 1024×768 against its design, and at phone width for no change.

## Depends on
- G2 (publisher settings, admin requests) and G3 (web editor) before step 2.
- PR #11 before the excerpt reader and reading patterns (S-53, S-57).
- Screens not built yet (S-71 map, S-91 reports) use the templates when they are built.
