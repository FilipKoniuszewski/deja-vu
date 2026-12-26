# Time in heart rate zones

[All decisions](README.md) · **ADR 0004**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-14 | Filip Koniuszewski |

> **Decision** · Estimate zone time from workout-linked samples. Show how much of the session the readings cover.

## Context

Two workouts can overlap in Apple Health or come from different recorders. Daily heart rate samples can include unrelated activity. Some imports provide only workout summaries.

## Decision

Read HealthKit average and maximum heart rate for each workout. On opening the sheet, request only samples linked to that workout. Fill missing statistics from valid, unpaused readings using the arithmetic sample mean and maximum. Keep one reading per timestamp.

### Linked series

Resolve the workout UUID in a [local Swift module](0006-swift-healthkit-series.md). Read singleton quantities directly and expand each multi-value sample by UUID with HKQuantitySeriesSampleQueryDescriptor.

A parent record contributes no additional time. Preserve explicit continuous intervals, clip them to the session and next observation, and subtract recorded pauses. An expansion error leaves the session unscored. Older clients without the module retain their point-only reader. See [Apple’s guide to condensed workout samples](https://developer.apple.com/documentation/healthkit/accessing-condensed-workout-samples).

### Coverage rules

For gaps between readings, assign time to the earlier reading, rounded to whole bpm. Never bridge a pause or resume.

| Pass                                                 | Minimum coverage | Maximum gap |
| ---------------------------------------------------- | ---------------: | ----------: |
| Standard, all sports                                 |              80% |        30 s |
| Retry for HealthKit swimming below standard coverage |              50% |        90 s |

Prefer the standard series whenever it qualifies. Explicitly measured spans are independent of the gap limit.

If the extended time exceeds the recorded duration beyond rounding tolerance, use the shorter gaps only if they reach 50%. Keep rejecting inconsistent durations.

Label successful second passes Estimated. A reading can represent up to 90 seconds during this pass, so longer gaps may hide changes in effort. The thresholds are provisional. High indicates standard coverage only. Display the sum of retained intervals and use it as the denominator for percentages. Below the pass minimum, show the coverage instead of zones, intensity and load, because shares of a small covered part misstate the workout.

### Zone settings

Store four inclusive lower bounds for Z2 through Z5 per HealthKit activity type in Expo SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. The athlete supplies all boundaries. Samples and settings stay on the device.

### Load points

For provisional [daily comparisons](0008-relative-daily-load.md) and [prior training](0005-personalized-morning-similarity.md), use the current profile retrospectively. Sum retained minutes multiplied by zone number across zones 1–5 for load points. Intensity describes effort per unit time.

## Consequences

### Easier

- The same measured intervals support zone percentages, load points and intensity estimates.

### Harder

- The breakdown may cover less than the recorded duration. Changing a profile reclassifies past workouts when opened again.
- Flag estimates and revisit source coverage and effective dates before treating comparisons as stable across zone edits.
