# 4. Estimate time in heart rate zones from workout-linked samples

## Status
Accepted

## Context
Two workouts can overlap in Apple Health or come from different recorders. Daily heart rate samples can include unrelated activity. Some imports provide only workout summaries.

## Decision
Read HealthKit average and maximum heart rate for each workout. On opening the sheet, request only samples linked to that workout. Fill missing statistics from valid, unpaused readings using the arithmetic sample mean and maximum. Keep one reading per timestamp.

Resolve the workout UUID in a [local Swift module](0006-swift-healthkit-series.md). Read singleton quantities directly and expand each multi-value sample by UUID with HKQuantitySeriesSampleQueryDescriptor. A parent record contributes no additional time. Preserve explicit continuous intervals, clip them to the session and next observation, and subtract recorded pauses. An expansion error leaves the session unscored. Older clients without the module retain their point-only reader. See [Apple’s guide to condensed workout samples](https://developer.apple.com/documentation/healthkit/accessing-condensed-workout-samples).

For gaps between readings, assign time to the earlier reading, rounded to whole bpm. Never bridge a pause or resume. First require 80% coverage with gaps up to 30 seconds. Explicitly measured spans are independent of this gap limit. Only for HealthKit swimming workouts below that threshold, retry with 50% coverage and intervals up to 90 seconds. Prefer the standard series whenever it qualifies. If the extended time exceeds the recorded duration beyond rounding tolerance, use the shorter gaps only if they reach 50%. Keep rejecting inconsistent durations.

Label successful second passes Estimated. A reading can represent up to 90 seconds during this pass, so longer gaps may hide changes in effort. The thresholds are provisional. High indicates standard coverage only. Display the sum of retained intervals and use it as the denominator for percentages.

Store four inclusive lower bounds for Z2 through Z5 per HealthKit activity type in Expo SecureStore with WHEN_UNLOCKED_THIS_DEVICE_ONLY. The athlete supplies all boundaries. Samples and settings stay on the device.

## Consequences
The breakdown may cover less than the recorded duration. Changing a profile reclassifies past workouts when opened again. For provisional [daily comparisons](0008-relative-daily-load.md) and [prior training](0005-personalized-morning-similarity.md), use the current profile retrospectively. Sum retained minutes multiplied by zone number across zones 1–5 for load points. Intensity describes effort per unit time. Flag estimates and revisit source coverage and effective dates before treating comparisons as stable across zone edits.
