# Front camera gaze in the excerpt reader: design

Date: 2026-12-03. Task 03.5. Status: proposed, awaiting approval.

## Intent

Without the camera, a page's reading time is split between its paragraphs by word count, so every paragraph on a page looks read at the same pace. The product owner wants the reading patterns authors see to be more accurate. With the reader's separate consent, the front camera estimates which part of the visible page the reader looks at, and the page's time is split by that instead of by words.

The requirement ("Front camera gaze (confirmed 2026-11-23, optional)") allowed building it only after a prototype showed it tells text zones apart. The prototype (dev screen `dev-gaze`, 2026-12-03) did so, and the product owner accepted the results.

## Prototype results and the calibration caveat

Test 2, 2026-12-03: one person (the product owner), one Samsung Android tablet, indoor light, head held still, a 9-point calibration just before the test. The share of readings in the right horizontal band was:

| Bands per page | Chance | Pupil, lid and head pose (chosen) | Pupil only |
|---|---|---|---|
| 2 | 50% | 100% | 76% |
| 3 | 33% | 93% | 64% |
| 4 | 25% | 86% | 51% |

About 7–8 frames a second, 121–141 ms a frame. The upper lid is the strongest vertical signal. GazeInceptionLite was dropped after test 1 (near chance on real eyes).

**Calibration may need more work.** This was a single test: one person, one device, one light, calibrated right before, head still. It has not been tested over several minutes of natural reading, in dim light, with glasses, on a phone, or with other people. The calibration (number of points, features, the quick check and its threshold, when to ask for a new calibration) may need tuning once those tests are done. This caveat goes into `docs/technical/reading-context.md` and the device test notes, and the feature is not released before those tests (and the DPIA) are done.

## Goals

- Readers aged 16 or over who agree get their page time split by where they looked, per paragraph part.
- Each reader calibrates once; the calibration stays on the phone and is reused.
- No face in view pauses the reading clock.
- Each stored session says whether it used the camera.

## Non-goals

- Anything stored beyond the existing per-paragraph totals: no frames, gaze points, dwell times or calibration leave the phone.
- Line- or word-level attribution. The estimate is per paragraph part.
- An iPhone build now. Android only; the iPhone camera permission text is decided before the first iPhone build.
- Self-calibration from reading (learning the mapping from normal reading without the 9 points). A possible later improvement, untested.
- A native (Kotlin, MediaPipe Tasks) rewrite. Only if battery or speed turn out to be a problem.

## Anti-goals (a failure even if it works)

- The reader feels watched: a visible camera preview while reading, a gaze dot, or copy that says "attention" or "eyes tracked" (`brand/voice.md`: reading patterns).
- Anything that could identify the reader leaves the phone.
- The camera running when the reader has not agreed, has withdrawn, or the excerpt is not being recorded.
- A bad calibration silently skews the totals. When the estimate is not trusted, the page falls back to word count.

## Decisions (product owner, 2026-12-03)

1. **Calibration once per reader, kept on the phone.** 9 points, as in the prototype. Saved only on the phone, deleted after 30 days or when the reader withdraws camera consent. A quick calibration (three points, about 5 s; changed 2026-12-04) at the start of each excerpt; if it fails, the reader is asked to calibrate again. This changes the requirement's wording "calibration … discarded" to "kept only on the phone and deleted on withdrawal or after 30 days"; `docs/product/requirements.md` is updated.
2. **Consent placement: option A.** Right after the reader says yes to reading patterns (first excerpt), a second, separate sheet offers the camera. Readers who already agreed to reading patterns before this ships see the camera sheet once, on their next excerpt. Calibration follows immediately after "yes". Withdrawal is in the existing reading patterns settings screen.
3. **Age: self-declared.** The camera sheet has a required "I am at least 16" checkbox. The app stores no birth date.
4. **Build on the prototype pipeline (approach 1).**
5. **One calibration per orientation (product owner, 2026-12-03).** On a phone, only portrait is calibrated; reading in landscape uses word count. On a tablet (shortest side at least 600 dp) the first calibration does portrait, then asks the reader to turn the tablet and does landscape, in one flow. Each orientation's calibration is stored and expires separately. Turning the device while reading switches to that orientation's calibration with no interruption; if it has none (skipped, expired), those pages use word count and a discreet "Calibrate for this position" link appears, never a blocking prompt.
7. **Full-screen reading (product owner, 2026-12-03, after the first device test).** On the tablet the page was small and two paragraphs filled at once. The post page now shows the excerpt's start and a "Read the excerpt" button; the excerpt is read on its own full-screen route (`/read/[id]`, no side menu), and only there are consent asked and time recorded. A tablet (shortest side 600 dp or more) gets 22/36 text in a column of at most 680 dp; a phone keeps 17/27. A part is credited only once the gaze has stayed on it 500 ms, and then from when the move began, so a gaze wavering between two close paragraphs no longer fills both.
6. The rest, proposed by Claude and accepted: consent stored on the server like the noise consent; turning reading patterns off also turns the camera off; a "used the camera" marker per session; no face pauses timing; Android only for now.

## Approaches considered

1. **Prototype pipeline (chosen).** VisionCamera 5 frame output, fast-tflite running BlazeFace and Face Mesh V2 in a worklet, geometric features (iris u/v, upper lid, head yaw/pitch), per-reader linear calibration. Tested on a device, 7–8 fps. Costs some battery; slower than native.
2. **Native Kotlin module with MediaPipe Tasks.** Probably faster and lighter on battery, but untested, needs new EAS builds for every iteration, and iOS would need its own module. Kept as the fallback.
3. **Camera only part of the time** to save battery. Rejected: it misses the moments the reader moves between paragraphs, which is what the camera is for.

## Design

### Consent and data

- `reading_consents` gets `camera_allowed boolean null`: null = never asked, false = declined, true = agreed (and declared 16+). Always null or false when `level = off`.
- `set_reading_pattern_consent` gains a `camera` argument (or a separate `set_reading_camera_consent(allowed)`; builder's call, matching how `noise` works). Setting `level = off` clears camera to false.
- `reading_patterns_context` returns `cameraAllowed` (null/false/true) with the existing `noiseAllowed`.
- `reading_sessions` gets `used_camera boolean not null default false`. `record_reading_session` takes it and stores true only when the reader's `camera_allowed` is true.
- Both recorded first in `docs/superpowers/specs/2026-10-21-lisette-database-design.md` and `lisette-schema.html` (card and changelog), then a new migration.
- `get_excerpt_patterns` is unchanged: camera and non-camera sessions count the same way for now.

### Reader flow (S-53)

1. Existing consent sheet. If the reader picks a recording level, and the device supports the camera pipeline (Android phone app), the camera sheet opens next.
2. Camera sheet: what it does (more accurate reading patterns per paragraph), the promise (images never leave the phone, nothing about your face is stored), required "I am at least 16" checkbox, "Yes, use the camera" / "No, thanks". "Yes" asks the OS camera permission; refusal saves false.
3. Calibration screen (full screen, the prototype's 9 points and intro text, no dots shown except the target). Phone: portrait only. Tablet: portrait, then "Turn the tablet" and landscape. Each saved to the phone with its orientation, screen size and a timestamp.
4. Each excerpt, when recording and `camera_allowed` and the current orientation has a calibration under 30 days: a quick calibration before the first page counts (changed 2026-12-04, replacing the one-point pass/fail check, which failed every time against a day-old calibration). Three points, top, middle and bottom (0.15, 0.5, 0.85 of the height, horizontally centred), about 5 s. The saved calibration stays the base; a vertical stretch and shift (corrected = a x predicted + b, a from 0.5 to 3, b within 2) is fitted to the three medians, applied for this excerpt only and never saved, before the per-page drift correction. It fails only when no face is seen or the points cannot be told apart (not in top, middle, bottom order, neighbours under 0.03 apart, or the outer two under 0.15): then "Calibrate again" or "Read without the camera". Skipped only if the full calibration for this orientation is under 5 minutes old. Rotating mid-excerpt switches calibration with no quick calibration (see decision 5).
5. Pressing "Next page" with the camera running (not swiping) corrects the estimate (2026-12-04): the median of up to 5 estimates from the last 0.8 s is compared with the button's height, and 0.3 of the difference is applied. Ignored over 0.25 of the screen or with fewer than 2 fresh estimates; all presses together shift at most 0.3. The drift correction learns on top of this shift, so the same offset is not corrected twice.
6. While reading: the camera runs with no preview. The reader thread (Gold line) follows the eyes, in any order: each part fills by the time looked at it plus what earlier views of the page credited, shows full at 55% of its expected time at the reader's pace, and never moves back while the page is open (2026-12-04: an unfilled line after finishing sent readers back; spreading the whole page time over the dwell made lines jump). Without the camera it fills in reading order at the reader's pace, as before. Recorded session data is the same either way.

Copy in Romanian and English via i18n, following `brand/voice.md`; strings are part of the plan's review.

### Gaze to paragraph parts

- Move the prototype's frame worklet and maths from `src/features/gaze/` into a reusable hook (`useGazeFrames` already is one) plus a small dwell accumulator.
- Each sample: features → calibrated screen point (window coordinates, as calibrated) → smoothed (short moving median) → matched to the paragraph part of the open page whose on-screen rectangle (measured with `measureInWindow`) contains its y, or the nearest within a small margin. Points far outside the text add nothing. Blinks (`open` below the threshold) add nothing.
- Dwell per part = time since the previous accepted sample, added to that part. Kept only for the open page view.
- Before the page view closes, `updatePage` gets weights = dwell on **all** parts, or on none (falls back to words) when the total dwell is under a minimum share of the page's active time, so a mostly lost face or a bad calibration never skews the split.
- Dwell and points are dropped when the view closes.

### Face pause

- `Signals` gets `face: boolean | null` (null = no camera). `tick` treats `face === false` as a pause. The face counts as missing only after about 1 s without one, so a dropped frame or blink does not pause.

### Settings

- The reading patterns settings screen gets a camera switch (and "Calibrate again"). Turning it off sets `camera_allowed` false and deletes the calibration from the phone.

### Platform

- Only where the camera pipeline exists: Android phone app (development build). Web and iPhone behave as today (no camera sheet).
- `dev-gaze` stays as a developer screen for the device tests.

## Constraints

- Requirements: separate, explicit, revocable consent; 16+; nothing but per-paragraph totals and the marker stored; no face pauses timing; DPIA before public release.
- Native modules need an EAS development build, never a local Android SDK. The current dev build already contains them.
- Tests first for the dwell accumulator, the weight rule, the face pause, calibration storage and expiry, and the database functions.
- `docs/product/requirements.md` (calibration wording, self-declared age) and `docs/technical/reading-context.md` (prototype results, calibration caveat, built design) are updated together.

## Left to the builder

- Smoothing window, nearest-part margin, the minimum dwell share for using weights, and the quick calibration thresholds (start from the prototype's numbers; they are part of the calibration caveat).
- Calibration storage format (the `src/lib/storage.ts` key-value store is fine: a few numbers and a date).
- Whether the camera stops between pages or runs for the whole excerpt (whole excerpt is simpler).
- Exact RPC signature for the camera consent.
