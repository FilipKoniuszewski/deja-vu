# 9. Select up to three observations from fixed matches

## Status

Provisional. [Report v3.1](../../deja-vu-app/src/recall/reportObservations.ts) is used by the v3.3 preview. The expanded preview supplies no load classifications so its content stays stable when optional analysis loads additional history. [Daily](0011-daily-report.md) separately supplies eligible load groups and may therefore choose a different context for the same dates.

## Context

Several groupings can describe the same dates. Picking the largest change can favor a small group. A user with few ratings can still have extensive heart readings.

## Decision

Use the existing ranked dates, exact horizon, deduplicated workouts, eligible morning scores and any already available [daily loads](0008-relative-daily-load.md). Do not initiate reads or change the matches.

1. Reserve one place for the existing workout observation when eligible. Require three rated sessions on two or more dates within an intensity. Rank by rated sessions, distinct rated dates, then Easy, Moderate, Hard. A strict majority of harder ratings takes priority over satisfaction. Retain workout IDs and dates. This observation covers the matched dates independently of the recovery group.
2. Select one shared recovery context. Rank groups by complete feeling-rested pairs if at least three exist overall. Otherwise rank by the heart metric with more complete pairs overall, preferring HRV on ties. Require three pairs of the ranking metric per candidate. Break ties by HRV coverage, then resting HR coverage, then Low, Typical, High load, one workout, multiple workouts, no recorded workout. If no group qualifies, use all matched dates. Unavailable session history cannot establish zero sessions.
3. Include feeling rested with three pairs. Fill remaining places with heart metrics with at least three pairs each, by descending pair count and HRV first on ties. Keep the raw mean change, including zero. Suppress unsupported sections. No single-date anecdote is generated.

## Shared HRV observation

Daily and the detailed preview use the same local [HRV observation](../../deja-vu-app/src/recall/hrvObservation.ts) after each has selected its own group. All-match summaries use the same function with the full set. Keep the horizon, context, direction counts, mean change in ms, estimated load flags, baseline coverage and exact contributing readings together. Preserve unrounded values until display. A missing [prior average](0012-hrv-recovery-context.md) reduces relative coverage only. Below three available baselines keep the coverage count and omit the percentage summary.

The observation contains local dates and measurements. It is an in-memory calculation with no persistence or transmission. The [synthetic example](../../deja-vu-app/src/recall/__tests__/hrvObservation.test.js) verifies agreement when Daily and details select the same dates.

## Consequences

Render the selected context alongside recovery text and each metric's own denominator. The underlying dates can differ, even in one group. Do not describe a joint occurrence without checking the intersection. Keep estimated loads identifiable. A broader count group may win over a narrower load group. This prioritizes coverage and needs evaluation on device. These historical summaries cannot establish causation or forecast a specific session.
