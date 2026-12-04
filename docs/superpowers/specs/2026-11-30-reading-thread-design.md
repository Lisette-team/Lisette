# The reading thread ("Firul lecturii"): design

Date: 2026-11-30. Task 03.5. Status: proposed, awaiting approval.

## Intent

The reading-pattern feature must stand out, both technically and visually. The author's heatmap (S-57) is static today. The product owner and Alex want reading to come alive: the author sees how the excerpt is read, and the reader sees, very subtly, what the app counts while they read.

## Goals

- **Author replay (S-57).** The Semnul bookmark travels down the excerpt along a Gold thread. It slows where readers lingered, loops back where they reread, and the thread thins where readers stopped. Play, pause and scrubbing with a finger.
- **Reader thread (S-53).** A very thin Gold line at the edge of the page grows while reading time is being counted and stops whenever it is not.
- The same thread connects both screens: what each reader sees growing is what the author sees replayed, in aggregate.

## Non-goals

- A live view for the author. The author never sees who reads now or where (decision of 2026-11-30).
- Showing other readers' patterns to a reader.
- Haptics or tilt on the author side (option B, rejected on 2026-11-30).
- Front camera gaze. It is a separate prototype; if it passes, it later refines the same thread and replay without redesign.

## Anti-goals (a failure even if it works)

- The reader is distracted from reading, or feels watched.
- The replay reads as a real person, a score or a quality verdict.
- The reader's line suggests the app knows the exact line or where the eyes are. It shows the estimate, by paragraph.

## Constraints

- Requirements "Confirmed Reading Patterns for Authors": aggregate only, 10-reader threshold, steps with text labels, no numbers or scores, paragraphs compared only within the same excerpt.
- Data: `get_excerpt_patterns` already returns steps 0–4 per paragraph for linger, reread and stop, per context filter. **The replay uses only these steps. No schema change and no new raw numbers.**
- Brand: Gold is a decorative accent. Gold on Paper is 2.24:1, so the Gold line is never the only carrier of information. Reduced motion is honoured. Copy follows `brand/voice.md`: reading patterns, never attention.
- Runs in Expo Go, on Android and on the web (author side). New dependency: `react-native-reanimated` (with `react-native-worklets` if SDK 58 requires it), installed with `npx expo install`.

## Approaches considered

1. **Replay of the aggregate (chosen).** The animation is derived from the existing steps. It is honest (no invented reader) and needs no new data.
2. **Live author view.** Rejected: it conflicts with the threshold and no-individual-reader rules and feels like surveillance.
3. **Haptic and tilt layers (B), lamp (C).** Rejected by the product owner.

## Design

### Reader thread (S-53, `excerpt-reader.tsx`)

- Shown only when the session is recorded (phone app, reader opted in, recordable excerpt). Never on the web, never without consent.
- A 1.5 dp Gold line in the left margin beside each visible paragraph part. The time counted on the page fills the parts **in reading order, top to bottom**: each part fills over its expected time at the reader's own pace (`expectedMs`: the median of pages read so far, 230 words a minute before the first page), and the next starts only when it is full (changed 2026-12-02 after testing: filling all parts at once by words did not match how people read). Display only; the session still splits a page's time by words. Parts already read stay full.
- It advances once per tracker tick (1 s) and eases linearly over that second, so it creeps rather than jumps. While time is paused (background, face down, flat and untouched), it stops and dims to about 40%.
- Decorative for screen readers (not announced). Explained in one line in the consent sheet and in Settings. Draft copy, pending review: "A thin gold line at the edge of the page shows the reading time being counted."
- Reduced motion: no easing; it updates once a second.
- Logic in a pure module `reader-thread.ts`: from tracker state and page parts to a fill (0–1) per part and a paused flag. Tested first.

### Author replay (S-57, `patterns/[id].tsx`)

- Available only when patterns are shown (threshold met). A "Replay" control (play/pause) above the text in the text section. Hidden under reduced motion; the static heatmap stays as it is.
- The Semnul bookmark (`semn-citeste.svg`, small, about 28 dp) moves down the left margin of the text, drawing the Gold thread behind it. The paragraph under it is gently emphasised; the selected layer's shading stays.
- Timeline, built by a pure module `replay.ts` from the steps (tested first):
  - Base time per paragraph proportional to its words, compressed so the whole excerpt plays in about 20–40 s.
  - Linger step 0–4 multiplies the paragraph's time (about 0.7× to 2×).
  - Reread step 2–4 adds a short loop back up over the paragraph, larger with the step.
  - Stop step 1–4 thins the thread below that paragraph (width and opacity), cumulatively; it never reaches zero.
  - Paragraphs without data play at base speed with no loop.
- Scrubbing: drag the bookmark along the margin, or tap a paragraph to jump there. Pause while dragging.
- The context filter (all / quiet / … / moving) reloads the patterns as today, so the replay shows "how it is read in quiet" and so on.
- A line under the control, draft copy: "A replay of how readers moved through the excerpt, put together from everyone who shared. Not a real reader."
- Web: same animation (Reanimated runs on web).

### Copy

New keys in `patterns`, English and Romanian, drafts to review: replay/pause labels, the replay note, the reader-thread note. No numbers.

## Left to the builder

Exact easing curves, the multipliers inside the stated ranges, the bookmark size and how the thread is drawn (SVG path or views), test IDs.

## Delivery

Two parallel tasks in separate worktrees, after Reanimated is installed on 03.5:

- **A, reader thread:** `reader-thread.ts`, its tests, `excerpt-reader.tsx`, consent and settings copy.
- **B, author replay:** `replay.ts`, its tests, a `ReplayView` component, `patterns/[id].tsx`, replay copy.

Both add i18n keys in different groups of names; the merge into 03.5 is done once both pass their tests.
