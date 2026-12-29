# The Daily morning report

[All decisions](README.md) · **ADR 0011**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Ask for a check-in or skip before showing today’s report. Start historical searches on request and reuse completed work.

## Context

The athlete needs a useful first summary before workout metadata and longer comparisons finish loading. Changing dates or editing a check-in can invalidate an in-flight search.

## Decision

| What appears                    | When                                                              |
| ------------------------------- | ----------------------------------------------------------------- |
| Similar mornings                | As soon as today’s initial ranking is ready                       |
| Workouts and days with workouts | Once session metadata is available                                |
| Training                        | At least 3 rated sessions across 2 or more dates in one intensity |
| One experience                  | No rated group observation and a comparable rated example        |
| The next morning                | At least 3 pairs covering at least half the eligible group       |
| HRV by load                     | At least 2 groups with 3 HRV pairs each                           |

### Startup

1. After a successful manual read with current-week data, save a startup flag in SecureStore. Load that week automatically on subsequent launches.
2. On return from the background after midnight, advance only if the selected date was today at load time. Use actual load time because the HealthKit cutoff may be historical.
3. Render the selected eligible page before starting today’s search. Keep the check-in prompt visible until save or skip. If the check-in read fails, keep the summary and retry available. The visible summary can update as workout metadata arrives in batches of up to 90 local dates.
4. Initialize Trends from Daily on each opening. Keep chart selection local to Trends so browsing older readings cannot move Daily to another week.

### Training and the next morning

Read group feedback only for sessions on matched dates. Score linked heart rate and zones only once saved v2 ratings could qualify. Both sections reuse the [shared observations and context selection](0009-report-observations.md#selection). With complete feedback reads, a difficulty headline also reports satisfaction among the same sessions. In Daily, skip overlapping same-sport recordings with different IDs when using ratings. Flag them in the count and keep the original records.

For **One experience**, consider eligible mornings in ranking order before the 20-date cap. Require all four check-in scores within one point and at least one shared concern if today has any. Keep the group unchanged. Reuse feedback already read and check up to eight further sessions. Use a check-in last edited before the first workout and the first qualifying rated session in start order. Include energy only from the exact next morning before today and before that day's first workout. Label an example outside the group. Open its date from the local summary. Keep this selection on the phone.

Keep both next-morning observations in the chosen group. Missing metadata leaves the comparison ungrouped.

Daily may combine HRV direction and feeling rested when [shared evidence qualifies](0009-report-observations.md#report-eligibility), the check-in read completed and every rested pair has HRV. Describe a unique combination occurring in at least half the shared pairs. Count ties in both measures. This provisional display rule treats all nine combinations equally and never affects ranking or group selection.

Use separate summaries if two combinations tie for half, none reaches half or combining would discard rated mornings. Keep the HRV average over all eligible HRV pairs. Show its own pair count when it covers more dates than the sentence. See the [overlap tests](../../deja-vu-app/src/recall/__tests__/jointRecovery.test.js).

### Load refinement

Show the count comparison while loading. Check [relative load](0008-relative-daily-load.md) for all matched training dates whose next morning precedes today, once there are at least three such dates. Read six weeks of prior history only if at least three dates have complete scores. Reuse those classifications across days one, three and seven. At each horizon apply its date limit and assess available pairs against the entire eligible group. Prefer load on equal coverage.

Stop if the session list changes. If the optional load read fails or exceeds three seconds, keep the count summary and allow a retry. Cache completed classifications for the exact ranking. This budget is separate from the six seconds available for refining the morning ranking.

### HRV by load

Show day counts and use one [HRV display unit](0012-hrv-recovery-context.md#display-rules) across groups. On expansion, compare starting and next-morning means for identical pairs and keep dates and readings on demand. Missing metadata or history cannot establish a day without a workout. The comparison does not adjust for regression to the mean.

### Cache and invalidation

| Event                            | Behavior                                                                                                               |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Tab switch                       | Reuse the day’s health snapshot, ranking and workout metadata. Retry the search after a failed check-in read.          |
| Metadata arrives                 | Reuse eligible morning scores from the current ranking.                                                                |
| Feedback edit                    | Invalidate the [training summary](0013-workout-feedback.md) by feedback revision independently of ranking.             |
| Saved morning entry or zone edit | Invalidate the ranking. Keep the summary visible during check-in updates.                                              |
| Refresh                          | Replace the health snapshot.                                                                                           |
| Exploration opens                | Freeze the ranking until dismissal. Then apply completed changes and use the latest version for the next search.       |
| Partial read                     | Keep usable check-ins. Retry incomplete check-ins on a later visit. Refresh the snapshot to retry a timed-out ranking. |

Use the [two cutoffs](0005-personalized-morning-similarity.md#eligibility-and-time-boundaries) from morning similarity. Cancel pending batches when leaving the active page and discard in-flight results.

## Consequences

### Easier

- Daily can show an early summary without sending reports or personal records to a server.

### Harder

- Reserve space during loading. Settle the [automatic ranking](0005-personalized-morning-similarity.md#refinement-and-reuse) before deriving the new report. Daily links to dates. Explore holds the full comparisons.
- Earlier days search only on request. Verify cold launch and check-in latency on iPhone.
