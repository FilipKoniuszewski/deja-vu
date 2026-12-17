# Workout heart rate series in Swift

[All decisions](README.md) · **ADR 0006**

| Status | Date | Author(s) |
| --- | --- | --- |
| Accepted · Device validation pending | 2026-12-15 | Filip Koniuszewski |

> **Decision** · Expand HealthKit series in Swift. Keep scoring and zone calculations in TypeScript.

## Context

Some older workouts showed an average heart rate but no usable intervals for zone calculations. [Apple documents how HealthKit can combine older measurements into series](https://developer.apple.com/documentation/healthkit/accessing-condensed-workout-samples).

The quantity sample interface in `@kingstinct/react-native-healthkit` 16.2.0 exposes a single quantity and timestamps per sample. It does not expose the individual values inside a series.

A workout average cannot tell us how long the athlete spent in each zone. Increasing the allowed gap between readings would still leave the underlying values inaccessible.

## Decision

Use Swift in a [local Expo module](../../deja-vu-app/modules/workout-heart/ios/) for the one operation that requires direct access to Apple's HealthKit series API. Keep the existing library for authorization, workout discovery, summary statistics and other health metrics.

### Read path

1. [TypeScript](../../deja-vu-app/src/health/workouts.ts) calls `WorkoutHeart.read(workoutUUID)`.
2. Swift resolves the workout and reads only heart rate samples linked to it. It returns individual quantities directly and expands multi-value samples with `HKQuantitySeriesSampleQueryDescriptor`. The parent record contributes no extra reading.
3. Each returned row contains the start and end times in Unix milliseconds and the heart rate in beats per minute. All processing stays on the iPhone.
4. TypeScript handles pauses, coverage, zones and training load under [ADR 4](0004-workout-heart-rate.md). React Native renders the result.

### Alternatives considered

- A fork of the HealthKit library would couple our change to its release cycle and require maintaining unrelated native code.
- A workout average or a time-only query could misrepresent intensity or include unrelated measurements.

### Device checks

Verify older workouts with known heart rate charts and check that recent workouts still agree with prior results. Missing source data cannot be recovered by this reader. Revisit the module if the library exposes individual series quantities and their time intervals.

## Consequences

### Easier

- The module reuses existing read permissions. Older development builds without it retain their point-only reader.

### Harder

- Native changes require an iOS rebuild. If an installed reader fails, the app leaves intensity unavailable.
- Missing source data cannot be recovered. Check older workout charts and recent results on iPhone. Revisit the module if the library exposes individual series quantities and intervals.
