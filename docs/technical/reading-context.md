# Reading context and paged attribution (task 03.5)

Excerpts open in a paged reader (S-53). Reading patterns are built from per-page time attribution plus two coarse context values per page: motion (`still` / `moving`) and noise (`quiet` / `moderate` / `loud`). Both are reduced on the phone each second; raw sensor values and audio never leave it. Requirements: "Confirmed Reading Patterns for Authors (heatmap)".

## Platforms

- Sessions are recorded **only in the phone app** (`recordsReading()` in `src/features/patterns/platform.ts`, `Platform.OS !== "web"`). It is tested on Android only; iPhone runs the same code with no iPhone-specific handling (clarified 2026-11-30). On the web the same paged reader shows, with no consent question, no sensors and no recording.
- Authors open their heatmap (S-57) in the app and on the web.

## Paged attribution (`pager.ts`, `tracker.ts`, `hash.ts`)

- Pagination: paragraphs are laid out line by line (the phone's own line breaks from `onTextLayout`, estimated from the width until measured and on the web) and a page takes lines until it is full. A paragraph may continue on the next page; every part keeps its paragraph index (segment ids stay paragraph indexes). Pages turn by swipe or by the previous/next buttons.
- Per page view, **active time = time visible minus pauses**. Time pauses when:
  - the app is in the background, the screen is off or the screen is unfocused (leaving the screen ends the session);
  - the phone lies face down (gravity along -z, mean z at or below -0.8 g from the motion source);
  - the phone lies flat face up (mean z at or above 0.9 g) with no touch for longer than the page's expected time = the page's words / the reader's running median pace over pages read so far in the session, 230 words a minute until there is a pace. Turning a page counts as a touch.
- A page's active time is split between its paragraph parts by word count. The tracker accepts an optional weight per part; the front camera gaze estimate supplies it (being built, see the last section).
- Rereads: going back to an earlier page, or returning to a page already viewed, adds one revisit to each paragraph shown for at least 1 s that had already earned time.
- Stop segment = the last paragraph reached, or null when the last page was reached. Sessions under 5 s of active time are not sent.
- Context is kept per page: each page keeps the dominant noise level and motion from the per-second samples taken while time counted, or null.
- Payload: `[{page, noise, motion, segments: [{segment, ms, words, revisits, hash}]}]` plus the stop segment. `hash` = SHA-256 of the paragraph's normalised plain text (whitespace collapsed, trimmed), computed by `hash.ts` on the phone and by `text_paragraphs` on the server; the server rejects a session whose hash differs. Unchanged paragraphs keep their data when the text is edited.
- Aggregation, the 10-reader threshold, context filters, retention (12 months, `purge_old_reading_sessions` scheduled with pg_cron where present) and opt-out deletion are in `get_excerpt_patterns` and the database design doc.

## Motion

- Source: the accelerometer through `expo-sensors` (`Accelerometer`, 10 Hz). It is part of Expo Go, so no development build is needed.
- Reduction (`src/features/patterns/motion.ts`): samples are grouped in windows of 10 (about 1 s). A window whose acceleration magnitude varies by more than 0.05 g (standard deviation) is `moving`, otherwise `still`; its mean z gives the orientation. Only the latest judgement is kept; each window's samples are dropped once judged. The reader samples it once a second.
- Status (2026-11-30): `expo-sensors` ~58.0.5 is installed and wired in `src/features/patterns/motion-source.ts`. Not yet checked on a phone (see the device check below).

## Noise: verification before building

The plan requires an Android API that gives the microphone input level **without writing audio to storage**. Findings (2026-11-23):

| Option | Input level without a file? | Usable here? |
|---|---|---|
| Android `AudioRecord` | Yes. `read()` pulls PCM into an in-memory buffer; no output file. A level (RMS / dBFS) can be computed from the buffer and the buffer discarded. Needs `RECORD_AUDIO`. | Only through native code: no installed package exposes it. A custom Expo module (Kotlin) needs an EAS development build. |
| `expo-audio` recorder (`useAudioRecorder`, `isMeteringEnabled`) | No. Metering comes from the recorder, which records to a file in the app cache ("expo-audio saves recordings in the app's cache directory by default"). | Not used: it is a temporary recording. |
| `expo-audio` `AudioStream` / `useAudioStream` (documented on the **latest** Expo docs) | Apparently yes: PCM buffers in memory via `onBuffer`, file recording optional. | Chosen. Reported in the SDK 58 type definitions (58.0.12); to re-check once installed. Not checked in Expo Go. |
| Android `MediaRecorder.getMaxAmplitude()` | Needs a configured recorder; normal use sets an output file (the `/dev/null` trick is undocumented behaviour). | Not chosen. |

Decision (2026-11-23, after the product owner asked for noise): build noise on `expo-audio`'s `AudioStream`. Reported for `expo-audio` 58.0.12 (SDK 58), not yet re-checked here because the package is not installed: its `AudioStream.types.d.ts` documents `start()` delivering PCM buffers in memory through `onBuffer`, and a file is written only if `startRecordingToFile` is called. Rules in the code:

- Only `AudioStream` with `onBuffer`. Never `startRecordingToFile`, `useAudioRecorder` or any recorder API.
- Listening starts with the reading session (excerpt open, screen focused, app in the foreground, phone app only) and only when the reader allowed the noise level **and** the phone granted the microphone. It stops and is released when the reader leaves or the app goes to the background.
- Reduction (`src/features/patterns/noise.ts`): each buffer's energy is added to a window and the buffer is dropped at once; a window is about one second of samples. Each window's RMS becomes dBFS and a level; the reader samples the latest level once a second and each page keeps its most frequent level, or null without a whole window.
- Provisional bands (`NOISE_BANDS_DBFS`): below -50 dBFS quiet, -50 to -30 moderate, -30 and above loud. **Microphone gain differs by phone**, so these bands must be calibrated on the test devices (a quiet room, a café, a street) before the values are trusted.
- Consent: the noise level has its own switch in the first-open sheet and in Settings. Turning it on asks the phone for the microphone; a refusal keeps sharing the reading position with noise empty. The server also ignores any noise level unless the reader allowed it.

Status (2026-11-30): `expo-audio` ~58.0.12 is installed, with its config plugin in `app.json` (microphone permission text). `src/features/patterns/noise-source.ts` streams buffers through `AudioModule.AudioStream` only; `noiseSupported` is true in the phone app. Not yet checked on a phone.

Expo Go or development build: **not verified.** Whether `AudioStream` is part of the Expo Go build for SDK 58 has not been checked on a phone. If it is missing there, it needs an EAS development build (`eas build --profile development --platform android`), never a local Android SDK.

## Device check still to do

On a real Android phone, with the noise level allowed:
1. Read a public excerpt for a minute, then leave it.
2. Check that no audio file exists in the app's cache or files directories (`adb shell run-as <package> ls -R cache files`, or the app's storage in Android settings), before and after the session.
3. Check that the microphone indicator turns off when leaving the excerpt or switching apps.
4. Calibrate `NOISE_BANDS_DBFS` in a quiet room, a café and a street.
5. Check that motion reads still on a table and moving while walking.
6. Refuse the microphone: the session is still recorded, with noise empty.

Record the outcome in `docs/testing/devices.md` (created with the gaze tests; 05.3 adds its rows).

## Front camera gaze: verification before building

Requirements: "Front camera gaze (confirmed 2026-11-23, optional)". Separate, explicit, revocable consent, readers aged 16 or over; frames and gaze points stay on the phone and are discarded; the calibration stays only on the phone and is deleted on withdrawal or after 30 days (one per orientation); only the per-paragraph totals are stored, with a marker that the session used the camera; no face detected pauses timing. It refines reading patterns; it does not measure anything else. The rule was: build it only after a prototype shows that the estimate reliably tells text zones apart on the test devices. The prototype did (2026-12-03, results below), so the feature is being built: design in `docs/superpowers/specs/2026-12-03-front-camera-gaze-design.md`, tasks in `docs/superpowers/plans/2026-12-03-front-camera-gaze.md`. A DPIA still comes before public release. The sections below are the research from 2026-11-30; parts that the prototype replaced are marked **Dropped**.

Findings (2026-11-30, before the prototype), from package registries, READMEs, the VisionCamera docs and the model cards. "Checked" means read in a source or in the model file itself; "inferred" means reasoned from the sources and still to be confirmed on a phone.

### Camera frames

| Option | Live frames to JS / ML? | Expo Go? | Usable here? |
|---|---|---|---|
| `expo-camera` ~58.0.14 (installed, ISBN scanning) | No. VisionCamera's own comparison lists realtime frame processing as missing in Expo Camera (checked). | Yes | Not for gaze. Stays for barcodes. |
| `react-native-vision-camera` 5.2.5 (latest, 2026-11-25, MIT) | Yes: `useFrameOutput({ onFrame(frame) { 'worklet' … } })` (the v5 name for frame processors), with `react-native-vision-camera-worklets` and `react-native-worklets` (checked). | **No.** "VisionCamera is a third-party native package and runs in an Expo Development Build" (checked). | Chosen. Built on Nitro Modules (New Architecture). |

- VisionCamera v5 needs `react-native-nitro-modules` (>= 0.37.2; latest 0.37.2) and `react-native-nitro-image` (0.15.2) (checked on npm). It has **no Expo config plugin**; the docs add permissions in `app.json` and run prebuild (checked). The app already gets `CAMERA` on Android from the `expo-camera` plugin.
- `react-native-worklets` 0.13.0 is already in `node_modules` (pulled in by Reanimated and Expo Router) and is the version Expo SDK 58 pins in `bundledNativeModules.json` (checked). `react-native-vision-camera-worklets` accepts any version (`*`) but is developed against 0.9.1, and VisionCamera against React Native 0.85.3; this app runs 0.88.0. Compatibility with 0.88 is **inferred, not proven**.
- Frames arrive in the sensor's orientation with `orientation` and `isMirrored` metadata; the camera does not rotate them unless `enablePhysicalBufferRotation` is set (checked). Front camera frames must be un-mirrored consistently before cropping an eye.
- **Dropped:** `react-native-vision-camera-resizer` 5.2.5 converts a frame to RGB at a set size on the GPU (Vulkan on Android, needs Android 8+; `isResizerAvailable()` for a fallback), with `float32` values 0 to 1 and `interleaved` (NHWC) layout (checked). It resizes **the whole frame only**: `resize(frame)` takes no crop region (checked in `Resizer.nitro.ts`). Face and eye crops must be cut on the CPU from a small resized frame (inferred). Removed on 2026-12-02: its Android library needs minSdk 26 (the app has 24), which failed the first EAS build, and the prototype does not need it: it asks VisionCamera for `rgb` frames and does the crops itself.

### Running `.tflite`

- `react-native-fast-tflite` 3.0.1 (2026-04-21, MIT) is a Nitro rewrite: `loadTensorflowModel(require('…tflite'), delegates)`, `model.inputs` / `model.outputs` (name, dtype, shape), `runSync(ArrayBuffer[])` and `run(…)`; inputs and outputs are raw `ArrayBuffer`s (checked). On Android it bundles LiteRT 1.4.0 and `litert-gpu` (checked in `android/build.gradle`).
- Expo: config plugin `react-native-fast-tflite` with `enableAndroidGpuLibraries: true` adds `libOpenCL.so` as an optional native library; delegate `['android-gpu']`, or `[]` for CPU. NNAPI is deprecated on Android 15 (checked). `.tflite` must be added to Metro's `assetExts` (checked), so the app needs a `metro.config.js` (it has none).
- Inside a frame worklet: the README's example is for VisionCamera **v4** (box the model with `NitroModules.box`), says v5 "can access HybridObjects directly", and that its v5 integration example is private (checked). So calling `model.runSync` in a v5 `onFrame` worklet is **inferred to work, not documented**. First thing to check on a phone.
- fast-tflite's devDependencies are React Native 0.73; working on 0.88 with Nitro 0.37 is **inferred**.
- Alternative (not chosen): a custom Expo module in Kotlin calling LiteRT directly. More native code, and an iPhone counterpart in Swift, against the rule that iPhone runs the same code without special handling.

### Face and iris landmarks

`face_landmarker.task` (3,758,596 bytes, Apache 2.0 per the Hugging Face model card `litert-community/MediaPipe-FaceLandmarker`) is a zip of three plain TFLite models. Read from the file itself (checked): no custom operators, so any TFLite runtime can run them.

| Model in the bundle | Input | Output |
|---|---|---|
| `face_detector.tflite` (BlazeFace short range, 230 KB) | `[1,128,128,3]` float32 | `regressors [1,896,16]`, `classificators [1,896,1]` (anchors to decode) |
| `face_landmarks_detector.tflite` (Face Mesh V2, 2.55 MB) | `[1,256,256,3]` float32 | `[1,1,1,1434]` = 478 x (x,y,z), including 10 iris points; face presence `[1,1,1,1]` |
| `face_blendshapes.tflite` (955 KB) | `[1,146,2]` | 52 expression scores (not needed) |

| Option | Iris? | Status | Usable here? |
|---|---|---|---|
| A. Run the two TFLite files above through fast-tflite in the frame worklet | Yes (10 iris points) | Packages current (checked). We write BlazeFace anchor decoding, the face crop to 256x256 and tracking from the previous frame's landmarks in TypeScript (inferred work). | **Proposed.** No own native code; same code on iPhone. Speed of the CPU crop in a worklet unknown. |
| B. Custom Expo module (Kotlin) wrapping MediaPipe Tasks `FaceLandmarker` (`com.google.mediapipe:tasks-vision` 1.2.3, `LIVE_STREAM` mode) | Yes | Official; does detection, cropping and tracking itself (checked: running modes on the MediaPipe page). | Fallback if A is too slow. Needs Swift for iPhone too. |
| C. `react-native-vision-camera-face-detector` 2.1.0 (ML Kit, MIT, peer VisionCamera >= 5.0.10) | **No.** ML Kit gives 16 contour points per eye and an eye landmark; its docs do not mention iris or pupil (checked). | Current, v5 compatible (checked). | Enough to cut an eye box for the gaze model, not for an iris baseline. Second fallback. |
| D. `react-native-mediapipe` 0.6.0 (last release 2024-12) | Face landmarks | Built on VisionCamera v4 and `react-native-worklets-core` (checked in its `package.json`). | No: not compatible with VisionCamera v5 (inferred). |

### GazeInceptionLite (dropped after test 1)

**Dropped (2026-12-03).** On real eyes it scored 70/28/31% for 2/3/4 zones with a 5-point calibration (test 1, below), no better than the geometric baseline and near chance for 3 and 4 zones. The notes below stay as the reason it was tried and why it was expected to fail. Its model file and licence are not shipped.

Hugging Face `BcantCode/GazeInceptionLite` (MIT, uploaded 2026-04-26). Files: `gaze_inception_lite_single_f16.tflite` (165,152 bytes), `…single_int8`, `…dual_f16`, `…dual_int8`, Keras models and the training code (checked). Tensors read from the files (checked):

- Single eye: input `eye_image [1,64,64,3]` **float32** (f16 is the weights only), RGB, values divided by 255 (0 to 1, from `data_generator.py`); output `[1,2]` float32.
- Dual eye: three inputs `left_eye`, `face`, `right_eye`, each `[1,64,64,3]` float32 (in that stored order; match by name), output `[1,2]`.
- The output layer is a sigmoid: `(x, y)` in 0 to 1, where (0,0) is the screen's top left and (1,1) its bottom right; the card multiplies by screen width and height. It "assumes front-facing phone camera centered above screen" (checked).

Limits that matter (checked in the card and the training code):

- **Trained only on synthetic data** (card: 50,000 samples; `metadata.json`: 20,000 train). The eyes are drawn with PIL ellipses: an eye 75% of the crop wide, centred, the iris moved in proportion to the gaze label. No real faces, no head pose. The reported 4.2 mm error is on the same kind of synthetic images, not on people.
- Vertical iris movement in the drawings is at most 20% of the eye's height. Paragraph zones are mostly vertical, so the vertical signal is the weakest part.
- The eye crop must match the drawings: eye centred, about 75% of the crop's width. Which way "left" goes with a mirrored front camera is not stated.

Conclusion (inferred): on real eyes the raw output will not be a screen position. At best it moves with the iris and calibration maps it to the screen. The prototype should therefore compare it with a plain geometric baseline from the iris landmarks (iris centre relative to the eye corners and lids, mapped by the same calibration). Whichever separates zones better wins; if neither does, the feature is not built.

### How gaze feeds the tracker

This was the proposal; the built design below follows it, with weights on all parts or none.

`tracker.ts` splits a page view's active time by `part.weight ?? part.words` when the view closes (checked). Proposal:

- The gaze layer keeps, for the open page view only, a dwell time per paragraph part: each smoothed gaze point is matched to the part whose on-screen lines contain it (the pager already knows each part's lines), and the time since the previous point is added to that part. Points outside the text, or low-confidence points, add nothing.
- Before the page closes, it passes `updatePage` the same parts with `weight` = that part's dwell time. Set weights on **all** parts of the page or on none: a part without a weight falls back to its word count, which is a different unit. If all weights are 0 the tracker splits evenly, not by words, so in that case leave weights unset.
- Gaze points, dwell times and calibration are dropped when the view closes; only the tracker's per-paragraph milliseconds are sent.
- "No face detected pauses timing" needs a new `face` value in `Signals` that `tick` treats as a pause. The "session used the camera" marker is now designed and in the database: migration `supabase/migrations/20261203120000_reading_camera.sql` adds `reading_consents.camera_allowed`, `reading_sessions.used_camera`, `set_reading_camera_consent` and a `used_camera` argument on `record_reading_session`.

### Smallest prototype (step 1)

A developer screen (`dev-gaze`) in the phone app only, not reachable by readers: front camera, face and iris landmarks, the gaze estimates, a visible dot, a calibration, then a page of real text split into zones to read. The first plan was a **5-point calibration** (four corners and the centre, about 1 s per point, median of the samples). **Dropped:** test 1 used it and was weak; test 2 used 9 points and is the one that passed.

| Package | Version | Why |
|---|---|---|
| `react-native-vision-camera` | 5.2.5 | Front camera frames |
| `react-native-vision-camera-worklets` | 5.2.5 | `useFrameOutput` worklets, `useAsyncRunner` |
| ~~`react-native-vision-camera-resizer`~~ | 5.2.5 | **Dropped**: needs minSdk 26 (failed the EAS build); frames come as `rgb` |
| `react-native-nitro-modules` | 0.37.2 | Required by VisionCamera and fast-tflite |
| `react-native-nitro-image` | 0.15.2 | Required by VisionCamera |
| `react-native-fast-tflite` | 3.0.1 | Runs the two face models (the third, GazeInceptionLite, was dropped) |
| `react-native-worklets` | 0.13.0 (already present; SDK 58 pin) | Worklet runtime |
| `expo-dev-client` | ~58.0.15 (SDK 58 pin) | EAS development build |
| Model files in `assets/models/` | `face_detector.tflite`, `face_landmarks_detector.tflite` (unzipped from `face_landmarker.task`), `gaze_inception_lite_single_f16.tflite` (**dropped**) | About 3 MB |

Install with `npx expo install` so the SDK 58 pins apply. Configuration changes:

- `app.json` plugins: add `["react-native-fast-tflite", { "enableAndroidGpuLibraries": true }]`. No plugin for VisionCamera. Android already has `CAMERA` through `expo-camera`.
- The iPhone camera text is a single `NSCameraUsageDescription`, today set by the `expo-camera` plugin to the barcode sentence. It must cover both uses before any iPhone build; the wording needs the user's decision and `brand/voice.md` (say reading patterns, never "attention").
- New `metro.config.js` adding `tflite` to `resolver.assetExts`.
- New `eas.json` with a `development` profile (`developmentClient: true`, internal distribution); build with `eas build --profile development --platform android`, never a local Android SDK.

Frame loop (inferred design): front camera at about 640x480, frames dropped while busy; **dropped from this plan:** `pixelFormat: 'yuv'` and the resizer (the prototype uses `pixelFormat: 'rgb'` and crops from the frame itself); every few frames BlazeFace finds the face, otherwise the face box comes from the last landmarks; cut and resize the face to 256x256; landmarks; cut each eye to 64x64 around the iris and eye-corner points; compute the geometric features (the gaze model step was dropped); smooth (a short moving median or a One Euro filter); map through calibration; draw the dot on the JS thread. 10 to 15 estimates a second is enough for reading.

### Must be checked on a phone

1. `model.runSync` from fast-tflite works inside a VisionCamera v5 `onFrame` worklet (not documented for v5). **Passed** on the tablet.
2. VisionCamera 5.2.5, worklets 0.13.0 and fast-tflite 3.0.1 build and run together on React Native 0.88 in the EAS development build; `expo-camera` and VisionCamera coexist (one camera open at a time). **Build and run passed** (EAS development build, tablet). Coexistence with `expo-camera` (the ISBN scanner) is **not tested yet**.
3. Time per frame of the CPU face and eye crops in the worklet; GPU delegate versus CPU for the landmark model; phone temperature over ten minutes. Frame time was measured (about 121-150 ms a frame, 6-8 fps, see results); temperature over ten minutes is **open**.
4. Mirroring and rotation of front frames, in portrait and landscape (`orientation` is `default`). Handled well enough for the prototype to pass in portrait on the tablet; landscape and the phone are **open**.
5. The pass test: after calibration, how often the estimate lands in the right zone for 2, 3 and 4 zones a page, for the geometric baseline and for GazeInceptionLite (done on one tablet, see results), with and without glasses, in good and dim light, on each test device. Record it in `docs/testing/devices.md`. Test 2 passed on one tablet, one person, indoor light; other devices, glasses and dim light are **open**.

### Licences to keep in the project

- VisionCamera and its worklets package (the resizer package was dropped and is not shipped), Nitro Modules, Nitro Image, fast-tflite, and the ML Kit face detector wrapper if used: MIT (npm metadata, checked). They arrive through `node_modules`; list them in the app's open-source notices.
- LiteRT (bundled by fast-tflite): Apache 2.0.
- `face_landmarker.task` and its models: Apache 2.0 (model card, checked). Keep the licence text and the three Google model card PDFs (BlazeFace short range, Face Mesh V2, Blendshape V2) next to the files, for example in `assets/models/LICENSES/`.
- GazeInceptionLite: MIT (card, checked). **Dropped, not shipped:** no licence file or card link to keep.

Decision proposal (2026-11-30, followed): build step 1 on VisionCamera 5.2.5 + fast-tflite 3.0.1, with landmarks from the MediaPipe models run through fast-tflite (option A), comparing two estimators (the geometric iris baseline and GazeInceptionLite single eye). If check 1 or 3 fails, move landmarks to a Kotlin module around MediaPipe Tasks (option B). Option A worked in the prototype at 7-8 fps (check 1 passed on the tablet), so B stays only as a fallback if battery or speed become a problem.

### Prototype results (2026-12-03)

Same Samsung Android tablet, indoor light, one person (the product owner), head held still, calibrated right before. Share of readings in the right horizontal band.

Test 1: 5-point calibration.

| Bands per page | Chance | Geometric | GazeInceptionLite |
|---|---|---|---|
| 2 | 50% | 100% | 70% |
| 3 | 33% | 73% | 28% |
| 4 | 25% | 45% | 31% |

About 6-7 frames a second, 150 ms a frame. GazeInceptionLite was dropped. The bottom zones failed with this calibration.

Test 2: 9-point calibration.

| Bands per page | Chance | Pupil, lid and head pose (chosen) | Pupil only |
|---|---|---|---|
| 2 | 50% | 100% | 76% |
| 3 | 33% | 93% | 64% |
| 4 | 25% | 86% | 51% |

About 7-8 frames a second, 121-141 ms a frame. The upper lid is the strongest vertical signal.

**Calibration may need more work**: this was a single test: one person, one device, one light, calibrated right before, head still. It has not been tested over several minutes of natural reading, in dim light, with glasses, on a phone, or with other people. The calibration (number of points, features, the quick check and its threshold, when to ask for a new calibration) may need tuning once those tests are done. The feature is not released before those tests (and the DPIA) are done.

Still to test, each recorded in `docs/testing/devices.md`:

- Several minutes of natural reading without recalibrating.
- Dim light.
- Glasses.
- Another person.
- A phone (the tests so far were on a tablet).

### Built design (decided 2026-12-03)

Full design: `docs/superpowers/specs/2026-12-03-front-camera-gaze-design.md`. Plan: `docs/superpowers/plans/2026-12-03-front-camera-gaze.md`. In short:

- Consent is separate from reading patterns and offered right after it; the reader declares age 16 or over (no birth date stored). Turning reading patterns off turns the camera off.
- The pipeline is the prototype's: VisionCamera 5 frames, BlazeFace and Face Mesh V2 in fast-tflite, geometric features (iris, upper lid, head pose), a linear calibration per reader. Android phone app only.
- 9-point calibration, saved only on the device, deleted after 30 days or on withdrawal. One calibration per orientation: phone portrait only (landscape uses word count); tablet (shortest side at least 600 dp) portrait and landscape, each expiring separately. A three-point quick calibration runs at the start of each excerpt (2026-12-04, see the design spec).
- While reading, each gaze point is smoothed and matched to the paragraph part under it. Time on each part is kept for the open page only, then passed to the tracker as weights on all parts, or none (word count) when too little gaze was found. No face for about 1 s pauses timing.
- Stored: the per-paragraph totals and a `used_camera` marker per session. Frames, gaze points, dwell times and calibration never leave the device.

Sources: npm registry entries for each package (versions, licences, peers); VisionCamera docs in `margelo/react-native-vision-camera` (`docs/content/docs/index.mdx`, `frame-output.mdx`, `resizer.mdx`, `a-frame.mdx`, `async-frame-processing.mdx`, `visioncamera-vs-expo-camera.mdx`) and `react-native-vision-camera-resizer/src/specs`; `mrousavy/react-native-fast-tflite` README, `MIGRATION_V2_TO_V3.md`, `src/specs/Tflite.nitro.ts`, `android/build.gradle`; `expo` 58.0.19 `bundledNativeModules.json`; developers.google.com MediaPipe Face Landmarker and ML Kit face detection concepts; Hugging Face `litert-community/MediaPipe-FaceLandmarker` and `BcantCode/GazeInceptionLite` (README, `metadata.json`, `src/model.py`, `src/data_generator.py`); Google Maven index for `tasks-vision`; tensor shapes read from the downloaded model files.

### Head movement (2026-12-03, after the first reading test)

On the tablet, moving the head after calibrating spoilt the estimate, and two close paragraphs filled at once. Changes, all still part of the calibration caveat:

- **Head measures.** Each frame also gives where the eyes' middle is in the frame (`hx`, `hy`) and the outer eye corners' distance as a share of the frame width (`size`, larger when closer). Screen x is fitted on u, yaw, hx and size; y on v, lid, pitch, hy and size. The fit is ridge least squares on standardised measures (penalty 0.02 per row), so a measure that barely varied while calibrating gets little or no weight. Calibrations saved before this have fewer weights and are read as none: the reader calibrates again.
- **Second calibration round.** After the 9 points, the reader is asked to move the head a little (closer, further or to a side) and follows 5 more points (corners and centre). 14 rows in all.
- **Drift correction while reading** (`drift.ts`). When a page view closes, the 10th–90th percentile of its raw vertical estimates is compared with the same share of its text's extent. A stretch (0.5 to 2) and shift (at most 0.4) move half the way towards that page's fit. Pages need at least 20 estimates (about 3 s). The correction lives for the open excerpt only, on the phone.
- **Switching parts.** A part gets time only once the gaze has stayed on it 500 ms, and then from when the move began (`SWITCH_MS` in `dwell.ts`).
- **Full-screen reading.** The excerpt is read on its own screen (`/read/[id]`), with no side menu; a tablet gets 22/36 text in a column of at most 680 dp.
