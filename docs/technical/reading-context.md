# Reading context: motion and noise (task 03.5)

Reading patterns may carry two coarse context values per session: motion (`still` / `moving`) and noise (`quiet` / `moderate` / `loud`). Both are reduced on the phone; raw sensor values and audio never leave it. Requirements: "Confirmed Reading Patterns for Authors (heatmap)".

## Motion

- Source: the accelerometer through `expo-sensors` (`Accelerometer`, 10 Hz). It is part of Expo Go, so no development build is needed.
- Reduction (`src/features/patterns/motion.ts`): samples are grouped in windows of 20 (about 2 s). A window whose acceleration magnitude varies by more than 0.05 g (standard deviation) is `moving`, otherwise `still`. Only the window counts are kept; each window's samples are dropped once judged. The session sends the majority, or null without samples.
- Status (2026-11-23): `expo-sensors` is **not installed** yet (the install was refused by the session's permission settings). `src/features/patterns/motion-source.ts` returns no source, so motion is sent as null. Wiring it is the three lines in that file's comment after `npx expo install expo-sensors`.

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
- Listening starts with the reading session (excerpt open, screen focused, app in the foreground) and only when the reader allowed the noise level **and** Android granted the microphone. It stops and is released when the reader leaves or the app goes to the background.
- Reduction (`src/features/patterns/noise.ts`): each buffer's energy is added to a window and the buffer is dropped at once; a window is about one second of samples. Each window's RMS becomes dBFS and a level. The session sends the most frequent level (a tie goes to the quieter one), or null without a whole window.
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
