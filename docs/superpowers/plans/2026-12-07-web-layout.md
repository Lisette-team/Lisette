# Web Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From 960 px up, the private screens follow the v6 web designs instead of the phone column.

**Architecture:** `Screen` learns two wide shapes (`reading`, centred; `page`, left-aligned and wide). Two shared pieces in `src/ui/` (`SplitView`, `DataTable`) carry the list-and-detail and table screens. Each screen branches on `useWide()`; below 960 px it renders exactly what it renders today.

**Tech Stack:** Expo SDK 58, React Native + react-native-web, Expo Router, Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-web-layout-design.md`

## Global Constraints

- Below `wideBreakpoint` (960) nothing changes; existing tests pass unchanged (Jest's window is 750 px).
- No new features, palette entries or navigation entries. Colours, fonts and spacing come from `src/ui/theme.ts`.
- Selection lives in the URL, so reload and Back keep it.
- Hover feedback on every row and button; Enter activates, Escape closes dialogs.
- Opening a manuscript marks it opened: it must still take a press, never happen on its own.
- New copy goes in `src/i18n/ro.json` and `en.json`, following `brand/voice.md`.
- No commits until the user has seen the code.

## Review Focus

- Resizing across 960 px with a form half filled: typed text survives.
- A `?id=` that names nothing (deleted, someone else's): the detail pane says so, the list still works.
- Long titles and names in a 1024 px window: cells and rows wrap or cut, never overlap.
- A failed load: the error and retry sit in the pane that failed.
- Selected table rows that a filter then hides: bulk actions only touch visible rows.

---

### Task 1: Screen shapes, footer row, hover

**Files:** Modify `src/ui/screen.tsx`, `src/ui/button.tsx`, `src/ui/list-row.tsx`, `src/ui/theme.ts`. Test: `tests/web-layout.test.tsx`.

**Produces:** `Screen` prop `width?: "reading" | "page"` (default `"reading"`); `readingMaxWidth = 680`, `pageMaxWidth = 1160`. On wide: the footer is a wrapping row and its buttons keep their own width.

- [ ] Test: wide + `width="page"` → column `maxWidth` 1160, `alignSelf` flex-start; wide default → 680; narrow → 480.
- [ ] Implement; run `npx jest tests/web-layout.test.tsx tests/ui-kit.test.tsx`.

### Task 2: SplitView

**Files:** Create `src/ui/split-view.tsx`. Test: `tests/web-layout.test.tsx`.

**Produces:** `SplitView({ title, intro?, list, detail, emptyDetail })`: heading, then a 380 px list pane and a flexible detail pane, each scrolling on its own. Wide only; callers branch.

- [ ] Test: renders list and `emptyDetail` when `detail` is null; renders `detail` otherwise.
- [ ] Implement; run the test.

### Task 3: DataTable

**Files:** Create `src/ui/data-table.tsx`. Test: `tests/web-layout.test.tsx`.

**Produces:** `type Column<T> = { key: string; title: string; flex: number; render: (row: T) => ReactNode | string }`;
`DataTable<T extends { id: string }>({ columns, rows, onOpen, rowLabel, selected?, onToggle?, selectLabel? })`.

- [ ] Test: header titles and cells show; pressing a row calls `onOpen(row)`; with `onToggle`, the row's checkbox calls it with the id and does not open the row.
- [ ] Implement; run the test.

### Task 4: S-40 submissions inbox

**Files:** Modify `src/app/(app)/(tabs)/submissions.tsx`. Test: `tests/submission-inbox.test.tsx`.

Wide: table with Author, Work, Call, Received, Status, Mark; filters All, Unopened, In review, On hold, Selected; "Move to review, N selected" over `transition_submission` for selected rows whose status is `submitted` or `on_hold`. Narrow: unchanged.

- [ ] Test (wide): columns show; "In review" filter hides other rows; selecting a row then filtering it away leaves no bulk button; the button calls `transition_submission` with `target: "in_review"`.
- [ ] Implement; run the test.

### Task 5: S-41/S-42 submission detail

**Files:** Modify `src/app/(app)/submission/[id].tsx`. Test: `tests/submission-detail.test.tsx`.

Wide: left pane = manuscript (an "Open manuscript" press shows `BookReader` inside the pane, not in a Modal) and sharing requests; right 360 px pane = status, history, materials, contact, evaluation, decisions.

- [ ] Test (wide, publisher): no reader before the press; after it, reader inside testID `submission-reader`; evaluation fields present.
- [ ] Implement; run the test.

### Task 6: S-43 calls

**Files:** Move the editor to `src/features/calls/call-editor.tsx`; create `src/features/calls/calls-workspace.tsx`; modify `(tabs)/calls.tsx`, `call/[id].tsx`. Test: `tests/call-editor.test.tsx`.

**Produces:** `CallEditor({ id, embedded?, onSaved? })`; `CallsWorkspace({ selected: string | null })`.

Wide: list left with the open call marked and "New call" under it; editor right. `/calls` and `/call/[id]` both render the workspace.

- [ ] Test (wide): `selected="new"` shows list and empty form together; after saving, the list reloads.
- [ ] Implement; run the call and publisher tests.

### Task 7: S-14 settings and S-90 admin

**Files:** Modify `publisher-settings.tsx`, `admin/publisher-requests.tsx`. Test: `tests/publisher-onboarding.test.tsx`.

Wide: settings in two columns (intake and genres left; call materials, sharing, authors right). Admin: `SplitView`, request list left, chosen request (`?id=`) right with the verification choice and actions.

- [ ] Test (wide admin): choosing a request shows its email and Approve; an unknown `?id=` shows the empty detail.
- [ ] Implement; run the test.

### Task 8: S-20 manuscripts and S-28 my submissions

**Files:** Create `src/features/manuscripts/work-detail.tsx` (from `manuscript/[workId].tsx`); modify `(tabs)/manuscripts.tsx`, `manuscript/[workId].tsx`. Test: `tests/manuscripts-screen.test.tsx`.

Wide: works left, versions and actions of the chosen one right (`?work=`); the Submissions tab is a `DataTable` with Publication, Call, Work, Sent, Status.

- [ ] Test (wide): choosing a work shows its versions beside the list; Submissions shows the table.
- [ ] Implement; run the manuscript tests.

### Task 9: Reader screens and the whole check

**Files:** Modify only what the browser check shows (home, library, post, profile, settings, composer).

- [ ] `npx tsc --noEmit` and `npx jest -w 2`: clean.
- [ ] In the browser at 1440×900, 1024×768 and 390 px: publisher, admin, writer and reader accounts; compare with `docs/design/screens/*-web.png`.
- [ ] Report differences from the designs and what is left (S-44 has no screen of its own yet; S-57 waits for PR #11).
