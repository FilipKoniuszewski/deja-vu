# Selecting report observations

[All decisions](README.md) · **ADR 0009**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Choose up to three observations by evidence coverage. Keep the matched dates fixed.

## Context

Several groupings can describe the same dates. Picking the largest change can favor a small group. A user with few ratings can still have extensive heart readings. [Daily](0011-daily-report.md) and the detailed preview must describe the same dates in the same way.

## Decision

[Selection](../../deja-vu-app/src/recall/reportObservations.ts) uses the existing ranked dates, the exact horizon, deduplicated workouts, eligible morning scores and any [daily loads](0008-relative-daily-load.md) that are already available. It starts no reads and never changes the matches.

All observations are in-memory calculations on the phone. They exclude notes, keep unrounded values until display and flag an estimated load only from contributing dates. Daily supplies eligible load groups. The detailed preview does not, so its content stays stable while optional analysis loads more history. The two can therefore choose different contexts for the same dates.

### Selection

1. **Workout** · Reserve one place for an intensity with at least three rated sessions on two dates. Rank by rated sessions, then rated dates, then Easy, Moderate, Hard.
2. **Recovery context** · Use feeling rested as the primary metric with at least three complete pairs overall. Otherwise use the heart metric with more pairs, preferring HRV. A candidate group needs three pairs of that metric, otherwise use all matched dates. Break ties by HRV coverage, resting HR coverage, then Low, Typical, High load, one workout, multiple workouts and no recorded workout. Unavailable history cannot establish zero sessions.
3. **Remaining places** · Add feeling rested with three pairs, then heart metrics with three pairs each by pair count, HRV first. Keep the raw mean change, including zero. Never generate a single-date anecdote.

### Shared workout observation

Daily and details use the same [workout observation](../../deja-vu-app/src/recall/trainingSummary.ts). Count distinct rated sessions and local dates in the intensity, and the intersection by workout ID, even on multi-session days. A strict majority rating harder than expected takes priority over satisfaction. Keep both distributions and the count rated both satisfied and harder.

Supporting rows keep both answers, activity, start time, date, ID and the estimated intensity flag. Daily classifies only rated sessions, so its denominator is unknown. Details count all sessions classified in the band. Unclassified sessions never enter the denominator. A missing rating may be skipped, legacy or unreadable and never implies dissatisfaction.

### Shared HRV observation

Each view selects its group, then calls the same [HRV observation](../../deja-vu-app/src/recall/hrvObservation.ts). All-match summaries use the full set. Keep the horizon, context, direction counts, mean change in ms, baseline coverage and contributing readings together.

A missing [prior average](0012-hrv-recovery-context.md) reduces relative coverage only. Below three baselines keep the count and omit the percentage. The [synthetic test](../../deja-vu-app/src/recall/__tests__/hrvObservation.test.js) checks that Daily and details agree on the same dates.

### Shared feeling-rested observation

Count only days in the group whose exact follow-up precedes the reference date. Complete pairs plus unpaired days equal that count. An unpaired day cannot distinguish an omitted entry, a late edit or a read failure.

Keep both dates, both 1–5 scores and the signed change per pair. Equal scores stay in the denominator. Three pairs unlock a sentence, and a strict majority sets the direction. The detailed preview renders recovery evidence from these same pairs. Compare reports only for matching contexts, horizons and dates.

### Morning rating evidence

Use one [rating observation](../../deja-vu-app/src/recall/recovery.ts) each for energy, muscle soreness, motivation and feeling rested. Keep the raw later score minus the earlier score. Only for muscle soreness is a negative change an improvement. Keep zero differences, dates, horizon, group, in-range and unpaired counts.

The detailed report keeps all four for all matches and each eligible load group. Daily and the load summary still lead with feeling rested. The other fields do not affect selection.

### Joint HRV and morning ratings

[Joint evidence](../../deja-vu-app/src/recall/jointRecovery.ts) pairs an eligible HRV observation with each rating on the same group, horizon, matched date and follow-up date. Count higher, unchanged and lower HRV against better, unchanged and worse ratings. Separately count follow-up HRV above, at or below the [prior average](0012-hrv-recovery-context.md). Keep shared pairs apart from counts available on one side only.

These counts describe co-occurrence. [Daily](0011-daily-report.md#training-and-the-next-morning) can describe one combination for feeling rested. Other joint counts stay internal. Higher HRV does not establish better recovery, and feeling less rested does not establish fatigue. Two eligible summaries can share fewer than three pairs.

### Report eligibility

[Assess each observation](../../deja-vu-app/src/recall/reportQuality.ts) on demand before generating report copy. These provisional editorial rules do not measure statistical significance. Apply the first matching rule and keep reasons internal.

| Placement             | Condition                                                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Omit                  | No observations                                                                                                                               |
| Details               | Fewer than three pairs or less than half of possible comparisons                                                                              |
| Caveat                | Minimum sample, exactly two rated days, partial or unknown coverage, estimated contributing load or intensity, or an incomplete relevant read |
| Eligible for headline | All remaining observations. Selection is optional.                                                                                            |

Coverage is paired days over in-range days in the group at the same horizon. Check shared dates and baseline subsets separately. For workouts use rated over classified sessions, which stays unknown in Daily. Never select by effect size or direction.

## Consequences

### Easier

- The report can show useful evidence even with few ratings. Each metric keeps its own denominator.

### Harder

- Dates can differ even within one group. Check the intersection before describing co-occurrence.
- A broader count group may win over a narrower load group. Evaluate this trade-off on device. Historical summaries cannot establish causation or forecast a session.
