# Device tests

## Front camera gaze

Task 03.5. Share of readings in the right horizontal band after a 9-point calibration. Chance is 50% for 2 bands, 33% for 3 and 25% for 4. The calibration may need more work: see "Calibration may need more work" in `docs/technical/reading-context.md`. The feature is not released before these tests and the DPIA are done.

| Date | Device | Condition | Pipeline | 2 bands | 3 bands | 4 bands | Frames a second | Notes |
|---|---|---|---|---|---|---|---|---|
| 2026-12-03 | Samsung Android tablet | Indoor light, one person, head still, calibrated just before | Test 1: 5 points, geometric | 100% | 73% | 45% | 6-7 (150 ms a frame) | Bottom zones failed |
| 2026-12-03 | Samsung Android tablet | Same | Test 1: 5 points, GazeInceptionLite | 70% | 28% | 31% | 6-7 (150 ms a frame) | Dropped |
| 2026-12-03 | Samsung Android tablet | Same | Test 2: 9 points, pupil, lid and head pose (chosen) | 100% | 93% | 86% | 7-8 (121-141 ms a frame) | |
| 2026-12-03 | Samsung Android tablet | Same | Test 2: 9 points, pupil only | 76% | 64% | 51% | 7-8 (121-141 ms a frame) | |
| | Tablet | Several minutes of natural reading, no recalibration | | | | | | |
| | Tablet | Dim light | | | | | | |
| | Tablet | Glasses | | | | | | |
| | Tablet | Another person | | | | | | |
| | Phone | Portrait | | | | | | |

## Reader flow check (tablet, development build)

Not done yet. To do: consent, camera sheet, calibration, read two pages; the session in the local database has `used_camera = true` and uneven milliseconds between the paragraphs of one page; turning the camera off in settings.

| Date | Device | Step | Result |
|---|---|---|---|
| | | | |
