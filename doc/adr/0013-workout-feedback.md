# Workout feedback versions

[All decisions](README.md) · **ADR 0013**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Save feedback per workout. Only explicit version 2 responses qualify for intensity highlights.

## Context

Multiple sessions can share a local date. An older response about feeling better or worse cannot tell us whether the athlete was satisfied or how difficult the session felt relative to expectations.

Records existing behavior in [workout feedback](../../deja-vu-app/src/checkin/workout.ts) and [storage](../../deja-vu-app/src/checkin/store.ts).

## Decision

Keep one record per HealthKit workout UUID in SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Retain the existing key prefix `dejavu.workout.v1.` for compatibility and version the saved payload. Keep missing, skipped and saved entries distinct. Treat malformed records as read errors.

### Version 2

Version 2 records satisfaction, perceived difficulty relative to expectations, a note of up to 240 characters and timestamps.

On the first explicit v2 answer, preserve any saved legacy response inside the record and start a fresh recording timestamp. Subsequent edits retain that timestamp and update the edit time. Never infer v2 answers from a legacy feeling.

### Report eligibility

Only saved v2 responses count toward the [workout observation](0009-report-observations.md#shared-workout-observation). Refresh feedback-dependent summaries after edits. Keep feedback and notes out of morning ranking.

For [paired difficulty](../product/morning-report.md#paired-evidence-and-personal-comparisons), freeze workout pairs before reading feedback. Both v2 answers must fall between session completion and the start of the reference day, including edits. A comparison without a heart rate claim uses all pairs with similar output as its coverage denominator. This keeps missing HR from excluding otherwise comparable ratings.

## Consequences

### Easier

- Notes stay local and retain the athlete’s language. [Daily](0011-daily-report.md) can distinguish difficulty from satisfaction.

### Harder

- Historical sessions can be rated later, so recall timing varies. A replaced workout UUID can break the association.
- Session counts and paired morning counts require separate denominators.
