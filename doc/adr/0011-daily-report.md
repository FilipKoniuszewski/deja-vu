# The Daily morning report

[All decisions](README.md) · **ADR 0011**

| Status | Date | Author(s) |
| --- | --- | --- |
| Accepted for iPhone evaluation | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Show a local summary for today. Start historical searches on request and reuse completed work.

## Context

The athlete needs a useful first summary before workout metadata and longer comparisons finish loading. Changing dates or editing a check-in can invalidate an in-flight search.

## Decision

| What appears | When |
| --- | --- |
| Similar mornings | As soon as today’s initial ranking is ready |
| Workouts and days with workouts | Once session metadata is available |
| Training | At least 3 rated sessions across 2 or more dates in one intensity |
| The next morning | At least 3 eligible pairs per observation |
| HRV by load | At least 2 groups with 3 HRV pairs each |

### Startup

1. After a successful manual read with current-week data, save a startup flag in SecureStore. Load that week automatically on subsequent launches.
2. On return from the background after midnight, advance only if the selected date was today at load time. Use actual load time because the HealthKit cutoff may be historical.
3. Render the selected eligible page before starting today’s search. Show the first summary before reading workout metadata in batches of up to 90 local dates.

### Training

Read feedback only for sessions on matched dates. Require three saved v2 ratings across at least two dates before scoring rated sessions with linked heart rate and zone data.

Reuse the detailed [workout observation](0009-report-observations.md#shared-workout-observation).

- **Group** · Choose the qualifying intensity with the most ratings. Break ties by rated days and then group order.
- **Difficulty** · If a strict majority felt harder than expected, report the count. With complete feedback reads, include satisfaction among those same sessions.
- **Otherwise** · Report satisfaction. Keep the headline counts separate from the rated subset.

### The next morning

Use [context selection](0009-report-observations.md) for workout count and relative daily load. Rank groups by paired check-ins when at least three are available overall. Otherwise use paired HRV.

Break ties with HRV coverage. Use all matches if no group qualifies. Keep both observations in the chosen group with separate denominators. Missing metadata leaves the comparison ungrouped.

### Load refinement

Show the count comparison while loading. Check load if enough paired workout dates could match or exceed its coverage, or if either condition below holds.

- Six paired workout dates could support two load bands.
- Three could accompany at least three paired dates without recorded workouts.

Score every session on those dates. Compare each complete day with the [preceding 42 local days](0008-relative-daily-load.md), requiring 12 complete training days. Prefer load on equal coverage. Flag estimates from the day or its baseline.

Stop if the session list changes. Keep the earlier summary on failure. Cache classifications for the exact ranking. Follow-ups never change that ranking.

### HRV by load

Show day counts and use the same [HRV display rule](0012-hrv-recovery-context.md) across groups. On expansion, compare starting and next-morning means for identical pairs. Round each average and the mean change independently. Keep dates and readings available on demand.

Missing metadata, incomplete training days or insufficient histories cannot establish a day without a workout. Starting values can differ. The comparison does not adjust for regression to the mean.

### Cache and invalidation

| Event | Behavior |
| --- | --- |
| Tab switch | Reuse the day’s health snapshot, ranking and workout metadata in memory. |
| Metadata arrives | Reuse eligible morning scores from the current ranking. |
| Feedback edit | Invalidate the [training summary](0013-workout-feedback.md) by feedback revision independently of ranking. |
| Saved morning entry or zone edit | Invalidate the ranking. Keep the summary visible during check-in updates. |
| Refresh | Replace the health snapshot. |
| Exploration opens | Freeze the ranking until dismissal. Then apply completed changes and use the latest version for the next search. |
| Partial read | Keep usable check-ins. Retry incomplete reads on a later visit and unavailable refinement on reopening. |

### Cutoffs and cancellation

A later morning entry extends only the ratings cutoff to its edit time. Keep HealthKit at the snapshot time. Apply both clocks to each date, capped at local noon.

Cancel pending batches when leaving the active page. Discard in-flight results and skip remaining batches.

## Consequences

### Easier

- Daily can show an early summary without sending reports or personal records to a server.

### Harder

- Reserve space during loading. Training and The next morning expand only when text exceeds four scaled lines. Keep their supporting dates and sessions in Explore similar mornings.
- Keep ranking refinement, full comparisons and personal notes in details. Earlier days search on request. Verify cold launch and check-in latency on iPhone.
