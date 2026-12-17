# Selecting report observations

[All decisions](README.md) · **ADR 0009**

| Status | Date | Author(s) |
| --- | --- | --- |
| Provisional | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Choose up to three observations by evidence coverage. Keep the matched dates fixed.

## Context

Several groupings can describe the same dates. Picking the largest change can favor a small group. A user with few ratings can still have extensive heart readings.

[Report v3.1](../../deja-vu-app/src/recall/reportObservations.ts) is used by the v3.3 preview. The expanded preview supplies no load classifications so its content stays stable when optional analysis loads additional history.

[Daily](0011-daily-report.md) separately supplies eligible load groups and may therefore choose a different context for the same dates.

## Decision

[Workout](#shared-workout-observation) · [HRV](#shared-hrv-observation) · [Ratings](#morning-rating-evidence) · [Joint evidence](#joint-hrv-and-morning-ratings) · [Eligibility](#report-eligibility)

Use the existing ranked dates, exact horizon, deduplicated workouts, eligible morning scores and any already available [daily loads](0008-relative-daily-load.md). Do not initiate reads or change the matches.

### 1 · Reserve a workout observation

Require three rated sessions on at least two dates within one intensity. Rank by rated sessions, then rated dates, then Easy, Moderate, Hard. A strict majority of harder ratings takes priority over satisfaction. Retain workout IDs and dates independently of the recovery group.

### 2 · Choose one recovery context

- **Primary metric** · Use feeling rested with at least three complete pairs overall. Otherwise use the heart metric with more pairs, preferring HRV on ties.
- **Eligibility** · Require three pairs of that metric per candidate. If no group qualifies, use all matched dates.
- **Ties** · Prefer HRV coverage, then resting HR coverage, then Low, Typical, High load, one workout, multiple workouts, no recorded workout. Unavailable history cannot establish zero sessions.

### 3 · Fill the remaining places

Include feeling rested with three pairs. Fill remaining places with heart metrics with at least three pairs each, by descending pair count and HRV first on ties. Keep the raw mean change, including zero. Suppress unsupported sections. No single-date anecdote is generated.

### Shared workout observation

Daily and details use the same [workout observation](../../deja-vu-app/src/recall/trainingSummary.ts). Count distinct rated sessions and distinct local dates in the selected intensity. Keep the distributions of satisfaction and difficulty, plus the number of sessions rated both satisfied and harder than expected.

Count the intersection by workout ID, even on multi-session days.

Preserve both answers, activity, start time, date, ID and estimated intensity flag for the supporting rows. Exclude notes. The headline rule and eligibility thresholds stay unchanged across horizons.

Daily scores rated sessions only. Its total classified sessions in the band and the count without an available rating remain unknown. Details can count both among sessions assigned to that intensity. Unclassified sessions never enter the band's denominator.

An unavailable rating may reflect a skipped, legacy, missing or unreadable entry. Do not infer dissatisfaction. Keep the local observation in memory for the current ranking and feedback revision.

### Shared HRV observation

Daily and the detailed preview use the same local [HRV observation](../../deja-vu-app/src/recall/hrvObservation.ts) after each has selected its own group. All-match summaries use the same function with the full set.

Keep the horizon, context, direction counts, mean change in ms, estimated load flags, baseline coverage and exact contributing readings together.

Preserve unrounded values until display. A missing [prior average](0012-hrv-recovery-context.md) reduces relative coverage only. Below three available baselines keep the coverage count and omit the percentage summary.

The observation contains local dates and measurements. It is an in-memory calculation with no persistence or transmission. The [synthetic example](../../deja-vu-app/src/recall/__tests__/hrvObservation.test.js) verifies agreement when Daily and details select the same dates.

### Shared feeling-rested observation

Daily and the detailed preview use the same [feeling-rested observation](../../deja-vu-app/src/recall/reportObservations.ts) after context selection. Count only days in that group whose exact follow-up precedes the reference date. The number of complete pairs plus unpaired days equals that count.

An unpaired day means at least one eligible score was unavailable. It cannot distinguish an omitted entry, a late edit or a read failure. Preserve the existing retry behavior.

Keep the two dates, both 1–5 scores, signed change and applicable estimated load flag for each contributing pair. Keep equal scores in the denominator. Only contributing dates can flag a load estimate.

Three pairs still unlock a sentence. A strict majority determines direction. Keep notes and unrelated scores out of the observation.

The detailed preview renders recovery evidence directly from the paired values used for each observation, including resting HR and HRV. This local snapshot adds no storage or reads. Compare reports only for matching contexts, horizons and dates.

### Morning rating evidence

Use one [rating observation](../../deja-vu-app/src/recall/recovery.ts) per field for energy, muscle soreness, motivation and feeling rested. Keep each pair's raw later score minus its earlier score. Only muscle soreness interprets a negative change as improvement.

Derive the displayed counts from the same pairs. Keep zero differences, local dates, horizon, group, in-range and unpaired counts. Exclude notes. An estimated load flag applies only within the relevant load group and only to contributing pairs.

The detailed report keeps all four observations for all matches and each eligible load group. Its existing load summary and the Daily headline still use feeling rested. Additional fields do not affect selection, thresholds or ranking. Compare physiological and subjective changes on shared date pairs only.

### Joint HRV and morning ratings

Daily and the detailed report attach [joint evidence](../../deja-vu-app/src/recall/jointRecovery.ts) to eligible HRV observations in the selected context. Require the same group, horizon, matched date and follow-up date. Compare each rating separately.

Keep the shared pairs, counts available on one side only and estimates from contributing dates. No overlap yields no joint evidence.

Count higher, unchanged and lower HRV against better, unchanged and worse ratings. Separately count follow-up HRV above, at or below the matched date's [prior average](0012-hrv-recovery-context.md) against those rating changes.

Use unrounded values. Missing baselines exclude only the relative comparison. Retain the actual score levels. Feeling less rested describes a change and does not establish fatigue.

These counts describe co-occurrence. Higher HRV does not establish better recovery. Even two eligible summaries can share fewer than three pairs. Keep joint counts internal. No new reads, ranking inputs, UI or transmission.

### Report eligibility

[Assess each observation](../../deja-vu-app/src/recall/reportQuality.ts) on demand before generating future report copy. These provisional editorial rules do not measure statistical significance or change the current preview. Keep reasons internal.

Apply the first matching rule. Workout selection already excludes groups below three ratings across two days.

| Placement | Condition |
| --- | --- |
| Omit | No observations |
| Details | Fewer than three pairs or less than half of possible comparisons |
| Caveat | Minimum sample, exactly two rated days, partial or unknown coverage, estimated contributing load or intensity, or an incomplete relevant read |
| Eligible for headline | All remaining observations. Selection is optional. |

Divide paired days by in-range days in the selected group at the same horizon. Check shared dates and baseline subsets separately.

For workouts use rated sessions over classified sessions of that intensity. Daily only classifies rated sessions, so its denominator remains unknown. Preserve coexisting answers and diverging signals. Never select by effect size or direction.

## Consequences

### Easier

- The report can show useful evidence even with few ratings. Render the selected context and each metric’s own denominator.

### Harder

- Dates can differ even within one group. Check the intersection before describing co-occurrence and keep estimated loads identifiable.
- A broader count group may win over a narrower load group. Evaluate this coverage trade-off on device. Historical summaries cannot establish causation or forecast a specific session.
