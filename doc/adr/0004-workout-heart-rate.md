# 4. Estimate time in heart rate zones from workout-linked samples

## Status
Accepted

## Context
Two workouts can overlap in Apple Health or come from different recorders. Daily heart rate samples can include unrelated activity. Some imports provide only workout summaries.

## Decision
Read HealthKit average and maximum heart rate for each workout. On opening the sheet, request only samples linked to that workout. Fill missing statistics from valid, unpaused readings using the arithmetic sample mean and maximum. Keep one reading per timestamp.

Assign each interval to the earlier reading, rounded to whole bpm. Drop intervals crossing a recorded pause or resume and those longer than 30 seconds. This cutoff is a provisional product choice for sparse records. Display the sum of retained intervals and use it as the denominator for percentages.

Store four inclusive lower bounds for Z2 through Z5 per HealthKit activity type in Expo SecureStore with WHEN_UNLOCKED_THIS_DEVICE_ONLY. The athlete supplies all boundaries. Samples and settings stay on the device.

## Consequences
The breakdown may cover less than the recorded duration. Changing a profile reclassifies past workouts when opened again. Before using these estimates in automatic comparisons, evaluate gaps across sources and support boundaries with effective dates.
