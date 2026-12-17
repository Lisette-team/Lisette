# Reading thread ("Firul lecturii") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A very subtle Gold reading thread for the reader (S-53) and an animated aggregate replay for the author (S-57).

**Architecture:** Two pure modules (`reader-thread.ts`, `replay.ts`) hold all the logic and are tested first. Two thin views animate them with Reanimated. Track A (reader) and track B (author) touch different files and run in parallel worktrees; Task 0 runs first, Task 5 last.

**Tech Stack:** Expo SDK 58, React Native, TypeScript, `react-native-reanimated`, `react-native-svg` (already installed), Jest with `jest-expo`, React Native Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-30-reading-thread-design.md`

## Global Constraints

- No schema change; the replay uses only the 0–4 steps of `SegmentPattern` (`src/features/patterns/api.ts`). No raw numbers or reader counts beyond what S-57 shows today.
- Reader thread only when the session is recorded (`recording` in `excerpt-reader.tsx`): phone app, opted in, recordable. Never on the web or without consent.
- Gold `colors.gold` is decorative; it never carries information alone. Reduced motion (`useReducedMotion` from Reanimated) is honoured.
- Copy: `brand/voice.md`; "reading patterns", never "attention". New keys go in the `patterns` group in both `src/i18n/en.json` and `src/i18n/ro.json`, with Romanian diacritics. Track A uses keys starting `thread`, track B keys starting `replay`.
- Files keep LF line endings. Run Jest from `D:\Lisette-wt\...` with an uppercase drive letter.
- Commits have no Co-Authored-By trailer.

## Review Focus

- A paragraph split over two pages: the reader thread fills each part from its own page's time, not the whole paragraph's.
- Time paused mid-second (face down): the thread stops and dims; it does not jump when reading resumes.
- An excerpt with one paragraph, or a paragraph with zero words (an image): the replay has no zero-length step and no division by zero.
- Filter change during playback: the replay restarts from the top with the new steps, no stale timeline.
- Segments with `null` steps (no data for that paragraph): base speed, no loop, thread unchanged.

---

### Task 0: Setup (coordinator, on `task/03.5-reading-patterns`)

- [ ] Commit the spec and this plan.
- [ ] `npx expo install react-native-reanimated` (plus `react-native-worklets` if the installer or the Reanimated docs for SDK 58 require it; add the Babel plugin only if the docs require it for SDK 58).
- [ ] `npx jest tests/reading` and `npx tsc --noEmit` pass; commit "Add react-native-reanimated for the reading thread".
- [ ] Create worktrees `D:\Lisette-wt\03.5-a` (branch `task/03.5-thread-reader`) and `D:\Lisette-wt\03.5-b` (branch `task/03.5-thread-replay`) from that commit, each with a `node_modules` junction to `D:\Lisette-wt\03.5\node_modules` and a copy of `.env.local`.

### Task A1: Reader thread logic

**Files:** Create `src/features/patterns/reader-thread.ts`, `tests/reader-thread.test.ts`.

**Interfaces:**
- Consumes: `Tracker`, `TrackerPage`, `expectedMs` from `./tracker`.
- Produces: `threadFills(t: Tracker, page: TrackerPage): { fills: number[]; paused: boolean }`. `fills[i]` belongs to `page.parts[i]`, in [0, 1].

- [ ] **Step 1: failing tests** in `tests/reader-thread.test.ts`, built with `startTracker`, `openPage`, `tick` and `touch`:
  - `fresh page has empty fills`: after `openPage` at t=0, `fills` are all `0`, `paused` false.
  - `fills grow with active time at the reader's pace`: a 230-word single-part page, ticks to 30 000 ms (fallback 230 wpm, so 60 000 ms expected) gives `fills[0]` ≈ `0.5` (`toBeCloseTo(0.5, 2)`).
  - `split by words`: parts of 100 and 300 words, 60 000 ms active → both fills ≈ `60000 * share / expectedMs(words)` with share by words, i.e. equal fills.
  - `capped at one`: 10 minutes on a 50-word page → `1`.
  - `earlier time on the same page counts`: read page 0 for 20 s, go to page 1, come back to page 0 → fills include the 20 s already credited plus the open view.
  - `split paragraph uses this page's part only`: a segment with a part on page 0 and one on page 1; time on page 0 does not fill the part on page 1.
  - `paused when face down`: a tick with `orientation: "faceDown"` → `paused` true and fills unchanged by the next 5 s of face-down ticks.
- [ ] **Step 2:** run `npx jest tests/reader-thread` → FAIL (module not found).
- [ ] **Step 3:** implement. Part time = `t.pages[page.index]?.parts[segment].ms` (closed views on this page) + the open view's share when `t.view?.page.index === page.index` (`view.activeMs` split by `weight ?? words`, as `closeView` does). Fill = `min(1, ms / expectedMs(t, part.words))`, `0` when `words` is 0. `paused = t.paused`.
- [ ] **Step 4:** run → PASS. **Step 5:** commit "Reader thread fills from the tracker (03.5)".

### Task A2: Reader thread view

**Files:** Create `src/features/patterns/reader-thread-view.tsx`. Modify `src/features/patterns/excerpt-reader.tsx`, `src/features/patterns/consent-sheet.tsx`, `src/app/(app)/reading-patterns.tsx`, both i18n files. Test: `tests/reading-patterns.test.tsx`.

**Interfaces:**
- Consumes: `threadFills` (Task A1).
- Produces: `ReaderThread({ fill, paused }: { fill: number; paused: boolean })`, a 1.5 dp Gold line, absolutely placed in the left margin of one paragraph part, `importantForAccessibility="no-hide-descendants"`, `accessibilityElementsHidden`, `testID="reader-thread"`.

- [ ] **Step 1: failing tests** in `tests/reading-patterns.test.tsx` (existing mocks; the Reanimated Jest mock if the library needs it):
  - `the reading thread shows only while recording`: with consent `standard` on the phone app, `getAllByTestId("reader-thread").length` equals the visible parts; with `mockPhoneApp = false`, or consent `off`, `queryAllByTestId("reader-thread")` is empty.
  - `the thread note is in the consent sheet and settings`: the English text `A thin gold line at the edge of the page shows the reading time being counted.` is on screen in both.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** render one `ReaderThread` beside each part on the current page when `recording`. Recompute `threadFills` on every tick (add a state value set in the tick interval). Height animates with `withTiming(fill, { duration: READING_TICK_MS, easing: Easing.linear })`; opacity `0.4` while `paused`, else `1`; with reduced motion, set values without timing. Add `patterns.threadNote` (EN as above; RO: `O linie subțire aurie pe marginea paginii arată timpul de citire care se numără.`) under the noise text in the consent sheet and in Settings.
- [ ] **Step 4:** `npx jest tests/reading` and `npx tsc --noEmit` pass. **Step 5:** commit "Show the reader a subtle Gold thread while time counts (03.5)".

### Task B1: Replay timeline logic

**Files:** Create `src/features/patterns/replay.ts`, `tests/replay.test.ts`.

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces:
  - `type ReplayInput = { segment: number; words: number; linger: number | null; reread: number | null; stop: number | null }`
  - `type ReplayStep = { segment: number; startMs: number; durationMs: number; loop: number; threadWidth: number; threadOpacity: number }`
  - `type ReplayTimeline = { totalMs: number; steps: ReplayStep[] }`
  - `buildReplay(input: ReplayInput[]): ReplayTimeline`
  - `positionAt(timeline: ReplayTimeline, ms: number): { index: number; progress: number }`: `index` into `steps`; `progress` is the bookmark's position inside that paragraph, 0 top to 1 bottom, including the loop back.

Values (from the spec ranges, fixed here):
- `T = clamp(totalWords * 60, 20_000, 40_000)` ms; base duration of a paragraph = `T * words / totalWords`, at least `600` ms (also for 0 words).
- Linger multiplier by step 0–4: `[0.7, 0.85, 1, 1.4, 2]`; `null` → `1`.
- Loop amplitude by reread step: `<2` or `null` → `0`, `2` → `0.25`, `3` → `0.4`, `4` → `0.6`. A loop adds `durationMs * loop` to the step; during the last part of the step the bookmark climbs back by `loop` of the paragraph and comes down again.
- Thread width starts at `3`; after a paragraph with stop step `s` (1–4) multiply by `[1, 0.9, 0.8, 0.7, 0.6][s]`, floor `0.75`. Opacity starts at `1`, same factors, floor `0.35`. A step's `threadWidth`/`threadOpacity` are the values drawn *through* that paragraph (before its own stop applies).

- [ ] **Step 1: failing tests** in `tests/replay.test.ts`:
  - `total time is between 20 and 40 s before lingering`: all steps 2 / null, 100 words → `totalMs` = `20000`; 1000 words → `40000`.
  - `lingering slows a paragraph`: two equal paragraphs, linger 4 and 0 → durations in ratio `2 / 0.7` (`toBeCloseTo`).
  - `rereading adds a loop`: reread 4 → `loop` `0.6` and duration `base * 1.6`; reread 1 → `loop` `0`.
  - `stopping thins the thread below, never to zero`: stops `[4, 4, 4, 4, 4, 4, 4, 4]` → widths decrease and the last ≥ `0.75`, opacity ≥ `0.35`; the first step's width is `3`.
  - `null steps play at base speed`: all nulls → equal durations for equal words, no loops, width `3` throughout.
  - `empty or zero-word paragraphs never last zero`: `[{ words: 0, … }]` → `durationMs` ≥ `600`, `totalMs` finite.
  - `positionAt walks through and loops back`: `positionAt(t, 0)` → `{ index: 0, progress: 0 }`; at `totalMs` → last index, `progress` `1`; inside a looping step, progress decreases during the loop and ends at `1`.
- [ ] **Step 2:** run `npx jest tests/replay` → FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** commit "Replay timeline from the reading-pattern steps (03.5)".

### Task B2: Replay view on S-57

**Files:** Create `src/features/patterns/replay-view.tsx`. Modify `src/app/(app)/patterns/[id].tsx`, both i18n files. Test: `tests/reading-patterns.test.tsx`.

**Interfaces:**
- Consumes: `buildReplay`, `positionAt` (Task B1); `textSegments` and `ExcerptPatterns` as used today in `patterns/[id].tsx`.
- Produces: `ReplayView({ segments, patterns, layer }: { segments: { index: number; html: string; words: number }[]; patterns: Map<number, SegmentPattern>; layer: Layer })`, rendering the text column with the bookmark and thread in its margin. It replaces the current paragraph list inside the text `PageSection` when patterns are shown; below the threshold the current static list stays.

- [ ] **Step 1: failing tests** in `tests/reading-patterns.test.tsx` (fake timers):
  - `replay plays and pauses`: with patterns shown, pressing `Replay` shows `Pause`; pressing it again shows `Replay`. The note `A replay of how readers moved through the excerpt, put together from everyone who shared. Not a real reader.` is on screen.
  - `no replay below the threshold`: `readers: 0` → no `Replay` button.
  - `no replay with reduced motion`: mock `useReducedMotion` → `true` → no `Replay` button, step labels still shown.
  - `tapping a paragraph moves the bookmark there`: press `segment-2` → `getByTestId("replay-bookmark")` has `accessibilityValue` `{ now: 2 }`.
  - `changing the filter restarts`: play, change filter, the button reads `Replay` again.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement. Measure each paragraph's `y` and height with `onLayout`; a shared value `clock` (ms) runs with `withTiming(totalMs, { easing: Easing.linear })` from the current time; the bookmark's `translateY` = paragraph `y + progress * height` from `positionAt` (computed on the JS side each frame via `useDerivedValue` with the timeline captured). The thread is a Gold `View` per paragraph, width `threadWidth`, opacity `threadOpacity`, height growing as the bookmark passes. Bookmark: `assets/illustrations/semn-citeste.svg`, about 28 dp, `testID="replay-bookmark"`, `accessibilityValue={{ now: index }}`. Dragging the bookmark (PanResponder) pauses and seeks; tapping a paragraph seeks to its `startMs`. The current paragraph gets a 1 dp Burgundy left rule. Keys `patterns.replay`, `patterns.replayPause`, `patterns.replayNote` (RO: `Reluare`, `Pauză`, `O reluare a felului în care cititorii au trecut prin fragment, alcătuită din toți cei care au împărtășit. Nu e un cititor real.`).
- [ ] **Step 4:** `npx jest tests/reading` and `npx tsc --noEmit` pass. **Step 5:** commit "Replay the reading thread on the patterns screen (03.5)".

### Task 5: Integration (coordinator)

- [ ] Merge `task/03.5-thread-reader` and `task/03.5-thread-replay` into `task/03.5-reading-patterns`; resolve i18n by keeping both key sets.
- [ ] `npx jest`, `npx tsc --noEmit`, `npx eslint src tests` pass.
- [ ] Whole-branch review against the spec; fix findings.
- [ ] Restart Metro; the product owner checks both screens on the Android phone.
