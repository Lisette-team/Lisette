# Reading context and paged attribution (task 03.5)

Excerpts open in a paged reader (S-53). Reading patterns are built from per-page time attribution plus two coarse context values per page: motion (`still` / `moving`) and noise (`quiet` / `moderate` / `loud`). Both are reduced on the phone each second; raw sensor values and audio never leave it. Requirements: "Confirmed Reading Patterns for Authors (heatmap)".

## Platforms

- Sessions are recorded **only in the Android app** (`recordsReading()` in `src/features/patterns/platform.ts`, `Platform.OS === "android"`). On the web the same paged reader shows, with no consent question, no sensors and no recording.
- Authors open their heatmap (S-57) on Android and on the web.

## Paged attribution (`pager.ts`, `tracker.ts`, `hash.ts`)

- Pagination: paragraphs are laid out line by line (the phone's own line breaks from `onTextLayout`, estimated from the width until measured and on the web) and a page takes lines until it is full. A paragraph may continue on the next page; every part keeps its paragraph index (segment ids stay paragraph indexes). Pages turn by swipe or by the previous/next buttons.
- Per page view, **active time = time visible minus pauses**. Time pauses when:
  - the app is in the background, the screen is off or the screen is unfocused (leaving the screen ends the session);
  - the phone lies face down (gravity along -z, mean z at or below -0.8 g from the motion source);
  - the phone lies flat face up (mean z at or above 0.9 g) with no touch for longer than the page's expected time = the page's words / the reader's running median pace over pages read so far in the session, 230 words a minute until there is a pace. Turning a page counts as a touch.
- A page's active time is split between its paragraph parts by word count. The tracker accepts an optional weight per part for a later camera estimate (not built).
- Rereads: going back to an earlier page, or returning to a page already viewed, adds one revisit to each paragraph shown for at least 1 s that had already earned time.
- Stop segment = the last paragraph reached, or null when the last page was reached. Sessions under 5 s of active time are not sent.
- Context is kept per page: each page keeps the dominant noise level and motion from the per-second samples taken while time counted, or null.
- Payload: `[{page, noise, motion, segments: [{segment, ms, words, revisits, hash}]}]` plus the stop segment. `hash` = SHA-256 of the paragraph's normalised plain text (whitespace collapsed, trimmed), computed by `hash.ts` on the phone and by `text_paragraphs` on the server; the server rejects a session whose hash differs. Unchanged paragraphs keep their data when the text is edited.
- Aggregation, the 10-reader threshold, context filters, retention (12 months, `purge_old_reading_sessions` scheduled with pg_cron where present) and opt-out deletion are in `get_excerpt_patterns` and the database design doc.

## Motion

- Source: the accelerometer through `expo-sensors` (`Accelerometer`, 10 Hz). It is part of Expo Go, so no development build is needed.
- Reduction (`src/features/patterns/motion.ts`): samples are grouped in windows of 10 (about 1 s). A window whose acceleration magnitude varies by more than 0.05 g (standard deviation) is `moving`, otherwise `still`; its mean z gives the orientation. Only the latest judgement is kept; each window's samples are dropped once judged. The reader samples it once a second.
- Status (2026-11-23): `expo-sensors` is **not installed** yet (not to be installed in this task). `src/features/patterns/motion-source.ts` returns no source, so motion and orientation are null and no pause from orientation happens. Wiring it is the three lines in that file's comment after `npx expo install expo-sensors`.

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
- Listening starts with the reading session (excerpt open, screen focused, app in the foreground, Android only) and only when the reader allowed the noise level **and** Android granted the microphone. It stops and is released when the reader leaves or the app goes to the background.
- Reduction (`src/features/patterns/noise.ts`): each buffer's energy is added to a window and the buffer is dropped at once; a window is about one second of samples. Each window's RMS becomes dBFS and a level; the reader samples the latest level once a second and each page keeps its most frequent level, or null without a whole window.
- Provisional bands (`NOISE_BANDS_DBFS`): below -50 dBFS quiet, -50 to -30 moderate, -30 and above loud. **Microphone gain differs by phone**, so these bands must be calibrated on the test devices (a quiet room, a café, a street) before the values are trusted.
- Consent: the noise level has its own switch in the first-open sheet and in Settings. Turning it on asks Android for the microphone; a refusal keeps sharing the reading position with noise empty. The server also ignores any noise level unless the reader allowed it.

Status (2026-11-23): **not installed.** Running `npx expo install expo-audio expo-sensors` was refused by this session's permission settings, so `src/features/patterns/noise-source.ts` and `motion-source.ts` are still stubs (`noiseSupported = false`, so the switch is hidden, and no source). Everything else is built and tested with mocked sources. After installing, only those two files change, as their comments describe. If the expo-audio config plugin is needed for the Android `RECORD_AUDIO` permission text, add it to `app.json` then.

Expo Go or development build: **not verified.** Whether `AudioStream` is part of the Expo Go build for SDK 58 has not been checked on a phone. If it is missing there, it needs an EAS development build (`eas build --profile development --platform android`), never a local Android SDK.

## Device check still to do

On a real Android phone, with the noise level allowed:
1. Read a public excerpt for a minute, then leave it.
2. Check that no audio file exists in the app's cache or files directories (`adb shell run-as <package> ls -R cache files`, or the app's storage in Android settings), before and after the session.
3. Check that the microphone indicator turns off when leaving the excerpt or switching apps.
4. Calibrate `NOISE_BANDS_DBFS` in a quiet room, a café and a street.
5. Check that motion reads still on a table and moving while walking.
6. Refuse the microphone: the session is still recorded, with noise empty.

Record the outcome in `docs/testing/devices.md` (created by 05.3).
