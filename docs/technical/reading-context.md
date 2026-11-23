# Reading context: motion and noise (task 03.5)

Reading patterns may carry two coarse context values per session: motion (`still` / `moving`) and noise (`quiet` / `moderate` / `loud`). Both are reduced on the phone; raw sensor values and audio never leave it. Requirements: "Confirmed Reading Patterns for Authors (heatmap)".

## Motion

- Source: the accelerometer through `expo-sensors` (`Accelerometer`, 10 Hz). It is part of Expo Go, so no development build is needed.
- Reduction (`src/features/patterns/motion.ts`): samples are grouped in windows of 20 (about 2 s). A window whose acceleration magnitude varies by more than 0.05 g (standard deviation) is `moving`, otherwise `still`. Only the window counts are kept; each window's samples are dropped once judged. The session sends the majority, or null without samples.
- Status (2026-11-23): `expo-sensors` is **not installed** in the project yet. `src/features/patterns/motion-source.ts` returns no source, so motion is sent as null. Wiring it is the three lines in that file's comment after `npx expo install expo-sensors`.

## Noise: verification before building

The plan requires an Android API that gives the microphone input level **without writing audio to storage**. Findings (2026-11-23):

| Option | Input level without a file? | Usable here? |
|---|---|---|
| Android `AudioRecord` | Yes. `read()` pulls PCM into an in-memory buffer; no output file. A level (RMS / dBFS) can be computed from the buffer and the buffer discarded. Needs `RECORD_AUDIO`. | Only through native code: no installed package exposes it. A custom Expo module (Kotlin) needs an EAS development build. |
| `expo-audio` recorder (`useAudioRecorder`, `isMeteringEnabled`) | No. Metering comes from the recorder, which records to a file in the app cache ("expo-audio saves recordings in the app's cache directory by default"). | Not acceptable: it is a temporary recording. |
| `expo-audio` `AudioStream` / `useAudioStream` (documented on the **latest** Expo docs) | Apparently yes: PCM buffers in memory via `onBuffer`, file recording optional. | Unverified for SDK 58 (`expo-audio ~58.0.12`), not installed, and not checked in Expo Go. |
| Android `MediaRecorder.getMaxAmplitude()` | Needs a configured recorder; normal use sets an output file (the `/dev/null` trick is undocumented behaviour). | Not chosen. |

Decision: **noise is not built.** Nothing installed gives the input level without a recording, and the only file-free routes need a new package (`expo-audio` with `AudioStream`, to be verified on SDK 58) or a custom native module with a development build. `reading_sessions.noise` stays empty, the consent screens do not offer the microphone switch, and `record_reading_session` already ignores a noise level unless the reader allowed the microphone. Open question for the product owner: which route to take (see the 03.5 report).

## Device check still to do

On a real Android phone, after a reading session: no audio file in the app's cache or files directories (`adb shell run-as <package> ls -R cache files`), and the motion value matches holding the phone still or walking. Record the outcome in `docs/testing/devices.md` (created by 05.3).
