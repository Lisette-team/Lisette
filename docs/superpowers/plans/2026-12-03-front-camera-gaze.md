# Front Camera Gaze in the Excerpt Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With a separate consent, readers aged 16+ calibrate once and the front camera splits each page's reading time between its paragraph parts by where they looked, instead of by words.

**Architecture:** The prototype's frame worklet (`src/features/gaze/use-gaze-frames.ts`) stays as is. New pure modules turn samples into a calibrated screen point (`calibration.ts`) and into dwell per paragraph part (`dwell.ts`); the excerpt reader feeds those dwells to the tracker as `part.weight` and a `face` signal pauses the clock. The server stores the camera consent and a per-session `used_camera` marker; nothing else changes on the server.

**Tech Stack:** Expo SDK 58, React Native 0.88, react-native-vision-camera 5.2.5, react-native-fast-tflite 3.0.1, Supabase (Postgres, pgTAP), Jest + React Native Testing Library, i18next.

**Spec:** `docs/superpowers/specs/2026-12-03-front-camera-gaze-design.md`

## Global Constraints

- Nothing leaves the phone but the existing per-paragraph totals and `used_camera`. No frames, points, dwell or calibration in any request or log in release code.
- Camera consent: separate, explicit, revocable, offered only after a recording consent level, with a required "at least 16" tick. `level = off` forces camera off.
- Calibration: 9 points (the prototype's `TARGETS`), one per orientation: phone portrait only; tablet (shortest side ≥ 600 dp) portrait then landscape in one flow. Kept only on the phone (`src/lib/storage.ts`), each deleted after 30 days, all on withdrawal.
- Camera pipeline only on the Android phone app (development build with the native modules). Web, iPhone and Expo Go behave as today.
- No camera preview while reading; copy follows `brand/voice.md` ("reading patterns", never "attention" or "eyes tracked"); every string in `src/i18n/ro.json` and `en.json` with diacritics.
- Tests first. Native modules: EAS development build only, never a local Android SDK (the current dev build already has them; no new native dependency in this plan).
- **No commit until the product owner has seen the code.** Commit steps below are run only after that review. Never add a Co-Authored-By trailer.
- The calibration caveat (single test: one person, one tablet, one light, head still) is written into the docs (Task 9) and the feature is not released before the device tests and the DPIA.

## Review Focus

1. **Rotating mid-excerpt, or a screen size changed since calibration** (split screen): expected: the tablet switches to the other orientation's calibration with no interruption; with none (phone landscape, skipped, expired, size changed) those pages use words and a discreet link offers to calibrate, never a blocking prompt. Tests in Tasks 3 and 7.
2. **Face lost for most of a page** (reader looks away, puts the phone down, bad light): expected: the clock pauses after about 1 s without a face, and a page with too little dwell uses word count, never a split from a handful of points. Tests in Tasks 4 and 5.
3. **Consent withdrawn or level turned off mid-excerpt or from settings:** expected: camera stops, calibration deleted, `camera_allowed` false, the next session has `used_camera` false. Tests in Tasks 1 and 8.
4. **Camera permission refused at the OS prompt, or revoked later in Android settings:** expected: `camera_allowed` saved false (refused) or the excerpt reads without the camera (revoked), never a crash or a stuck sheet. Tests in Tasks 6 and 7.
5. **Gaze points outside the text** (on the buttons, the margin, the thread): expected: they add no dwell. Test in Task 4.

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261203120000_reading_camera.sql` | `camera_allowed`, `used_camera`, updated consent/record/context functions |
| `supabase/tests/database/reading_camera.test.sql` | pgTAP for the above |
| `src/features/patterns/api.ts` | `cameraAllowed` in context, `setCameraConsent`, `usedCamera` on record |
| `src/features/gaze/calibration.ts` | Fit, predict, quick check, store/load/expire the calibration |
| `src/features/gaze/dwell.ts` | Smoothing, point → part, dwell per part, weights for the tracker |
| `src/features/gaze/support.ts` | `gazeSupported` platform gate |
| `src/features/patterns/tracker.ts` | `face` signal pauses |
| `src/features/gaze/camera-sheet.tsx` | Separate consent sheet with the 16+ tick |
| `src/features/gaze/calibration-view.tsx` | Full-screen 9-point calibration and the 1-point check, extracted from `gaze-screen.tsx` |
| `src/app/(app)/gaze-calibration.tsx` | Route that hosts the calibration view |
| `src/features/gaze/use-reading-gaze.ts` | Reader hook: camera output, calibrated points, face signal, dwell |
| `src/features/patterns/excerpt-reader.tsx` | Shows the camera sheet; wires the gaze hook into the tracker |
| `src/app/(app)/reading-patterns.tsx` | Camera switch, "Calibrate again" |
| `src/features/gaze/gaze-screen.tsx` | Reuses `calibration.ts` (prototype screen stays for device tests) |
| docs | requirements, reading-context, database design, schema html, device tests |

---

### Task 1: Database: camera consent and the session marker

**Files:**
- Create: `supabase/migrations/20261203120000_reading_camera.sql`
- Create: `supabase/tests/database/reading_camera.test.sql`
- Modify: `docs/superpowers/specs/2026-10-21-lisette-database-design.md` (`reading_consents`, `reading_sessions` rows), `docs/superpowers/specs/lisette-schema.html` (those two cards and the changelog only)

**Interfaces:**
- Produces:
  - `reading_consents.camera_allowed boolean null` (null never asked, false declined, true agreed); check `level <> 'off' or camera_allowed is not true`.
  - `set_reading_camera_consent(allowed boolean) returns void`: needs the caller's consent row; `allowed` true also needs `level <> 'off'`. Otherwise raises `not_allowed` (42501). False with a row is always accepted.
  - `set_reading_pattern_consent(level, noise, delete_history)`: unchanged signature; `level = off` also sets `camera_allowed = false` when it was true (keeps null as null).
  - `reading_sessions.used_camera boolean not null default false`.
  - `record_reading_session(excerpt_id, text_version_id, pages, stop_segment, used_camera boolean default false)`: stores `used_camera and coalesce(consent.camera_allowed, false)`. Drop the old 4-argument function in the migration.
  - `reading_patterns_context` adds `'cameraAllowed'` (the column value, null when no row).

- [ ] **Step 1: Write the failing pgTAP test** `reading_camera.test.sql`, reusing the fixture style of `patterns_are_opt_in_and_aggregate.test.sql` (one author, one public excerpt, two readers). Assertions:
  - context `cameraAllowed` is null before any consent;
  - `set_reading_camera_consent(true)` with no consent row throws `not_allowed`; after `set_reading_pattern_consent('standard', false)` it succeeds and context gives `true`;
  - `set_reading_pattern_consent('off', false)` leaves `camera_allowed = false`;
  - a reader with `camera_allowed` true recording with `used_camera => true` stores `used_camera = true`; a reader with camera false sending `used_camera => true` stores false; omitting the argument stores false;
  - `set_reading_camera_consent(false)` after true stores false and does not change `level`.
- [ ] **Step 2: Run it and see it fail:** `npx supabase test db` → FAIL (`column camera_allowed does not exist`).
- [ ] **Step 3: Update the database design doc and the schema html** (rows above, changelog line "2026-12-03: camera consent and used_camera (front camera gaze)").
- [ ] **Step 4: Write the migration** with the interfaces above. `create or replace` the context and consent functions; drop and recreate `record_reading_session` with the fifth argument; re-grant execute as the original migration does.
- [ ] **Step 5: Run** `npx supabase db reset && npx supabase test db` → all database tests PASS, including the existing patterns test.
- [ ] **Step 6: Commit** (after the product owner's code review): `git add supabase docs/superpowers/specs && git commit -m "Store the camera consent and mark sessions that used it (03.5)"`

### Task 2: API: camera consent and the marker on the client

**Files:**
- Modify: `src/features/patterns/api.ts`
- Test: `tests/reading-patterns-pure.test.ts` (new `describe("reading api camera")` with the existing fake Supabase helper from `tests/helpers`)

**Interfaces:**
- Consumes: Task 1 functions.
- Produces:
  - `ReadingContext.cameraAllowed: boolean | null`
  - `setCameraConsent(allowed: boolean): Promise<void>` → rpc `set_reading_camera_consent { allowed }`
  - `recordSession(excerptId, textVersionId, payload, usedCamera = false)` → adds `used_camera: usedCamera`
  - `getConsent()` returns `{ level, noiseAllowed, cameraAllowed }` (select adds `camera_allowed`)

- [ ] **Step 1: Failing tests:** `setCameraConsent(true)` calls rpc `set_reading_camera_consent` with `{ allowed: true }`; `recordSession("e","v",payload,true)` sends `used_camera: true`, and without the argument sends `false`; `getConsent` maps `camera_allowed: null` to `cameraAllowed: null`.
- [ ] **Step 2:** `npx jest tests/reading-patterns-pure.test.ts -t "camera"` → FAIL.
- [ ] **Step 3: Implement** the four changes in `api.ts`.
- [ ] **Step 4:** Same command → PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** (after review).

### Task 3: Calibration model and storage

**Files:**
- Create: `src/features/gaze/calibration.ts`
- Modify: `src/features/gaze/gaze-screen.tsx` (use `fitCalibration`/`predict` instead of its local `INPUTS`/`fitFor`/`predict`)
- Test: `tests/gaze.test.ts`

**Interfaces:**
- Consumes: `fitLinear`, `applyLinear`, `median`, `Point` from `geometry.ts`; `FEATURES` order from `use-gaze-frames.ts`; `getItem`/`setItem`/`removeItem` from `@/lib/storage`.
- Produces:
  ```ts
  export const CALIBRATION_TARGETS: Point[]; // the prototype's 3x3: x 0.12/0.5/0.88, y 0.08/0.5/0.92
  export const CALIBRATION_DAYS = 30;
  export type Orientation = "portrait" | "landscape";
  export type Calibration = { x: number[]; y: number[]; width: number; height: number; at: number };
  export const TABLET_MIN_SIDE = 600; // dp
  export function isTablet(width: number, height: number): boolean;
  export function orientationOf(width: number, height: number): Orientation;
  export function orientationsToCalibrate(width: number, height: number): Orientation[]; // phone ["portrait"], tablet ["portrait","landscape"]
  export function fitCalibration(rows: { features: number[]; target: Point }[], width: number, height: number, at: number): Calibration | null;
  export function predictPoint(c: Calibration, features: number[]): Point; // 0..1 of the calibrated screen
  export function usableFor(c: Calibration | null, width: number, height: number, now: number): c is Calibration;
  export function passesCheck(c: Calibration, features: number[][], target: Point): boolean;
  export function loadCalibration(o: Orientation): Promise<Calibration | null>;
  export function saveCalibration(o: Orientation, c: Calibration): Promise<void>;
  export function clearCalibration(): Promise<void>; // both orientations
  ```
  x uses features `[u, yaw]`, y uses `[v, lid, pitch]` (the prototype's "full" estimator). Storage keys `gaze.calibration.portrait` and `gaze.calibration.landscape`, JSON.

- [ ] **Step 1: Failing tests:**
  - `fitCalibration` on 9 rows generated from a known linear map recovers it: `predictPoint` of a new feature vector within 1e-6 of the truth;
  - returns null with fewer than 9 rows or constant features;
  - `usableFor`: false for null, false when `now - at > 30 days`, false when width or height differs by more than 5% (rotation: 800x1280 calibrated, 1280x800 now → false), true otherwise;
  - `passesCheck`: true when the median predicted point is within 0.15 (in both axes) of the target, false at 0.2 away, false with no samples;
  - `isTablet(800, 1280)` true, `isTablet(390, 844)` false; `orientationsToCalibrate` gives `["portrait"]` for 390x844 and 844x390, `["portrait","landscape"]` for 800x1280; `orientationOf(1280, 800)` is landscape;
  - `saveCalibration("portrait", c)` then `loadCalibration("portrait")` round-trips and `loadCalibration("landscape")` stays null (mock `@/lib/storage` as in `tests/reading-patterns.test.tsx`); corrupt JSON loads as null; `clearCalibration` removes both keys.
- [ ] **Step 2:** `npx jest tests/gaze.test.ts` → FAIL.
- [ ] **Step 3: Implement** `calibration.ts`; switch `gaze-screen.tsx` to it (its "basic" estimator may stay local; it is a prototype comparison).
- [ ] **Step 4:** `npx jest tests/gaze.test.ts` → PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** (after review).

### Task 4: Dwell per paragraph part

**Files:**
- Create: `src/features/gaze/dwell.ts`
- Test: `tests/gaze.test.ts`

**Interfaces:**
- Consumes: `Point`; `TrackerPart` from `@/features/patterns/tracker`.
- Produces:
  ```ts
  export type PartBox = { segment: number; top: number; bottom: number }; // window y, 0..1
  export const SMOOTH_SAMPLES = 5;   // moving median
  export const NEAR = 0.05;          // a point this far outside every part counts for the nearest one
  export const MIN_DWELL_SHARE = 0.5; // dwell under this share of the page's active time → word count
  export const MAX_GAP_MS = 1000;    // longer gaps between samples add nothing
  export type Dwell = { add(point: Point | null, at: number): void; setBoxes(boxes: PartBox[]): void; take(): Record<number, number> };
  export function createDwell(): Dwell;
  export function gazeWeights(parts: TrackerPart[], dwell: Record<number, number>, activeMs: number): TrackerPart[];
  ```
  `add(null, at)` (no face or blink) resets the gap. Each accepted point adds `min(at - previous, MAX_GAP_MS)` ms to its part. `take()` returns and clears the dwell. `gazeWeights` sets `weight` on every part (0 allowed) when the total dwell ≥ `MIN_DWELL_SHARE * activeMs` and at least one weight > 0; otherwise returns the parts without `weight`.

- [ ] **Step 1: Failing tests:**
  - two parts `[0.2,0.4]` and `[0.4,0.6]`; points at y 0.3 every 100 ms for 1 s then y 0.5 for 0.5 s → dwell ≈ {0: 1000, 1: 500} (±100);
  - a point at y 0.9 (outside, beyond `NEAR`) adds nothing; at y 0.63 counts for part 1;
  - a 3 s gap adds at most 1000 ms; `add(null)` between points adds nothing for the gap;
  - one outlier among steady points does not move dwell (median of 5);
  - `gazeWeights` with dwell {0: 600, 1: 0} and activeMs 1000 → weights 600 and 0 on both parts; with dwell {0: 300} and activeMs 1000 → no `weight` on any part; with empty dwell → no weights;
  - `take()` clears.
- [ ] **Step 2:** `npx jest tests/gaze.test.ts -t "dwell"` → FAIL.
- [ ] **Step 3: Implement** `dwell.ts`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** (after review).

### Task 5: Tracker: no face pauses the clock

**Files:**
- Modify: `src/features/patterns/tracker.ts` (`Signals`, `tick`)
- Modify: `src/features/patterns/excerpt-reader.tsx` (pass `face: null` until Task 7)
- Test: `tests/reading-patterns-pure.test.ts` (`describe("paged attribution tracker")`)

**Interfaces:**
- Produces: `Signals = { foreground; orientation; noise; motion; face: boolean | null }`. `tick` pauses when `signals.face === false`; `null` (no camera) changes nothing.

- [ ] **Step 1: Failing tests:** 3 ticks with `face: false` add no active time; with `face: null` and `face: true` time counts as before; existing tracker tests updated to pass `face: null`.
- [ ] **Step 2:** `npx jest tests/reading-patterns-pure.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** → PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** (after review).

### Task 6: Camera consent sheet and calibration screen

**Files:**
- Create: `src/features/gaze/support.ts`, `src/features/gaze/camera-sheet.tsx`, `src/features/gaze/calibration-view.tsx`, `src/app/(app)/gaze-calibration.tsx`
- Modify: `src/features/gaze/gaze-screen.tsx` (use `CalibrationView`), `src/i18n/ro.json`, `src/i18n/en.json` (`gaze.*` keys)
- Test: `tests/gaze-consent.test.tsx`

**Interfaces:**
- Consumes: Task 3 (`CALIBRATION_TARGETS`, `fitCalibration`, `saveCalibration`, `passesCheck`), `useGazeFrames`.
- Produces:
  - `gazeSupported: boolean` = Android, `recordsReading()`, and the VisionCamera native module loads (guarded `require`, false in Expo Go and tests).
  - `CameraSheet({ visible, busy, onChoose(allowed: boolean) })`: title, body, the promise line, required checkbox "Am cel puțin 16 ani" (Yes disabled until ticked), "Da, folosesc camera" / "Nu, mulțumesc". Yes requests the camera permission (`Camera.requestCameraPermission`, injected via a `requestCamera` prop for tests); refusal → `onChoose(false)`.
  - `CalibrationView({ mode: "full" | "check", onDone(result: Calibration | boolean | null) })`: full = intro text then the 9 targets (`TARGET_MS` 2500, `SETTLE_MS` 900, blinks below 0.12 dropped, median per point) → `fitCalibration` → `saveCalibration` → `onDone(calibration | null)`; on a tablet, after portrait, a "Întoarce tableta" step waits until `orientationOf(window)` is landscape and runs the 9 points again, saving each orientation; `onDone` gets the calibration of the current orientation; check = one centre target for 1 s → `onDone(passesCheck(...))`. Hidden 1-pixel camera preview, as in the prototype.
  - Route `/gaze-calibration?mode=full|check` renders `CalibrationView` and goes back with the result through a small module-level callback registry (`calibrationResult(id)` promise), so the reader can await it.
  - Copy (ro, final wording reviewed by the product owner with the code): title "Citește cu camera frontală", body explaining more accurate reading patterns per paragraph, promise "Imaginile nu pleacă niciodată de pe telefon și nu păstrăm nimic despre fața ta.", calibration intro "Urmărește punctul cu privirea, fără să miști capul." Matching English.

- [ ] **Step 1: Failing tests** (`gaze-consent.test.tsx`, `requestCamera` mocked): Yes is disabled until the 16+ box is ticked; ticked + permission granted → `onChoose(true)`; permission refused → `onChoose(false)`; "Nu, mulțumesc" → `onChoose(false)`; Romanian strings present in `ro.json`.
- [ ] **Step 2:** `npx jest tests/gaze-consent.test.tsx` → FAIL.
- [ ] **Step 3: Implement** the sheet, support gate, strings; extract the calibration phase of `gaze-screen.tsx` into `CalibrationView` and the route (calibration logic itself is covered by Task 3's tests; the view is checked on the device in Task 9).
- [ ] **Step 4:** → PASS; `npx tsc --noEmit` and `npx eslint src` clean.
- [ ] **Step 5: Commit** (after review).

### Task 7: Reader integration

**Files:**
- Create: `src/features/gaze/use-reading-gaze.ts`
- Modify: `src/features/patterns/excerpt-reader.tsx`
- Test: `tests/reading-patterns.test.tsx` (gaze hook mocked)

**Interfaces:**
- Consumes: Tasks 2–6.
- Produces:
  ```ts
  export function useReadingGaze(enabled: boolean): {
    camera: ReactNode | null;            // hidden <Camera> to render, null when not running
    face(): boolean | null;              // null when not running; false after 1000 ms without a face
    setBoxes(boxes: PartBox[]): void;
    takeDwell(): Record<number, number>;
    running: boolean;                    // calibration usable and check passed
  };
  ```
  It loads the calibration of `orientationOf(window)`, checks `usableFor(window size, now)`, opens `/gaze-calibration?mode=check` once per orientation per excerpt, and on failure offers "Calibrează din nou" (opens `mode=full`) or "Citește fără cameră" (not running for this excerpt). On rotation it switches to the other orientation's calibration; with none usable, `running` is false for those pages and it exposes `missingOrientation: boolean`, which the reader shows as a discreet link "Calibrează și pentru această poziție" (opens `mode=full` for that orientation only).
- Reader changes:
  - `ExcerptReader`: after `choose(level)` with a recording level, if `gazeSupported` and `context.cameraAllowed === null`, show `CameraSheet`; also show it when consent is already recording and `cameraAllowed === null`. On yes: `setCameraConsent(true)` then open `/gaze-calibration?mode=full`; on no: `setCameraConsent(false)`.
  - `PagedExcerpt`: `useReadingGaze(recording && gazeSupported && context.cameraAllowed === true)`; each rendered part's `View` reports its window box (`measureInWindow` / window height) to `setBoxes` on layout and page change; `signals()` adds `face: gaze.face()`; before `openPage` of a new page and before `finishSession`, apply `updatePage(tracker, { ...page, parts: gazeWeights(page.parts, gaze.takeDwell(), view.activeMs) })`; `onSession` passes `usedCamera = gaze.running`.

- [ ] **Step 1: Failing tests:**
  - recording consent, `cameraAllowed: null`, `gazeSupported` mocked true → the camera sheet shows; `cameraAllowed: false` → it does not; web/`gazeSupported` false → it does not;
  - with the gaze hook mocked to return dwell {0: 900, 1: 100} on a two-paragraph page of equal words, the recorded session gives paragraph 0 about 90% of the page's ms, and `recordSession` is called with `usedCamera` true;
  - hook returning empty dwell → split by words as today, `usedCamera` true still (the camera ran);
  - hook `face()` false → the session's active time does not grow while false;
  - hook with `running` false and `missingOrientation` true (rotated, no calibration) → the page splits by words, the link shows, and no sheet or calibration screen opens by itself.
- [ ] **Step 2:** `npx jest tests/reading-patterns.test.tsx` → FAIL.
- [ ] **Step 3: Implement** the hook and the reader wiring.
- [ ] **Step 4:** `npx jest` (whole suite) → PASS; `npx tsc --noEmit`, `npx eslint src` clean.
- [ ] **Step 5: Commit** (after review).

### Task 8: Settings: camera switch and recalibration

**Files:**
- Modify: `src/app/(app)/reading-patterns.tsx`, i18n files
- Test: `tests/reading-patterns.test.tsx`

**Interfaces:**
- Consumes: `getConsent().cameraAllowed`, `setCameraConsent`, `clearCalibration`, `gazeSupported`.
- Produces: when `gazeSupported` and level ≠ off: a "Camera frontală" switch (value `cameraAllowed === true`) and, when on, a "Calibrează din nou" button opening `/gaze-calibration?mode=full`. Switch off → `setCameraConsent(false)` + `clearCalibration()`. Switch on → the same 16+ sheet as the reader. Level set to off → `clearCalibration()` too.

- [ ] **Step 1: Failing tests:** switch hidden when `gazeSupported` false or level off; turning it off calls `setCameraConsent(false)` and removes `gaze.calibration` from the mocked storage; turning the level off removes it too.
- [ ] **Step 2:** → FAIL. **Step 3:** implement. **Step 4:** → PASS, `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** (after review).

### Task 9: Docs and the device check

**Files:**
- Modify: `docs/product/requirements.md` (front camera gaze bullet), `docs/technical/reading-context.md` (prototype results, built design, calibration caveat, packages list: resizer and GazeInceptionLite removed), `docs/superpowers/plans/2026-10-17-lisette-delivery.md` only if 03.5's task list names the camera
- Create: `docs/testing/devices.md` (gaze test record)

- [ ] **Step 1: Requirements:** replace "Frames, gaze coordinates and calibration stay on the device and are discarded" with "Frames and gaze coordinates stay on the device and are discarded; the reader's calibration stays only on the device and is deleted when the reader withdraws camera consent or after 30 days", and add "Age is self-declared in the camera consent (decided 2026-12-03)".
- [ ] **Step 2: reading-context.md:** add the test 1 and test 2 tables from the spec, the line "**Calibration may need more work**: …" copied from the spec's caveat, the open tests (several minutes of natural reading without recalibrating, dim light, glasses, another person, a phone), and replace "Nothing is built" with what was built.
- [ ] **Step 3: devices.md:** a table per device and condition (zones 2/3/4 hit rates, fps) with the 2026-12-03 tablet row and empty rows for the pending conditions.
- [ ] **Step 4: Device check** on the tablet with the current dev build (JS only, Metro): new reader flow end to end (consent → camera sheet → calibration → read two pages → session in the local database has `used_camera = true` and uneven ms between paragraphs of one page); turning the camera off in settings. Record in `devices.md`.
- [ ] **Step 5: Commit** (after review).
