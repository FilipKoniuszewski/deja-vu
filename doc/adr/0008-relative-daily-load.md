# Relative daily training load

[All decisions](README.md) · **ADR 0008**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-15 | Filip Koniuszewski |

> **Decision** · Compare each training day with its preceding 42 local days. Require at least 12 fully scored days.

## Context

Two sessions with different intensities can contribute to one day's workload. A fixed points threshold would classify the same total identically across training blocks even when the athlete's routine changes.

## Decision

Add **By load** to the expanded outcomes report. Keep [session scoring](0004-workout-heart-rate.md), the morning ranking and the count and intensity views unchanged.

### Day totals

Sum unrounded zone points across distinct workout UUIDs by local start date. A workout ending past the next midnight or lacking a valid score makes the day incomplete. A day without recorded sessions has its own category and does not establish rest.

### Six-week comparison

For each matched training date, collect complete training totals from the 42 preceding local dates. Include other matched dates inside this window. Require at least 12 totals. This gives roughly three observations per quartile at the minimum. The window and sample minimum are provisional.

Sort the totals and interpolate between adjacent values at zero-based position (n − 1) × p for p = 0.25 and 0.75.

| Day total                         | Label        |
| --------------------------------- | ------------ |
| Below the lower quartile          | Low load     |
| Between quartiles, including ties | Typical load |
| Above the upper quartile          | High load    |

Keep accepted swim estimates and indicate their presence in the day or its baseline. Exclude incomplete days and insufficient histories from the comparison with separate counts.

Keep each label fixed when switching HRV horizons. Each group needs at least three dates with paired readings for a summary. Two eligible groups enable a chart.

### Session checks

When re-reading matched sessions, require the same UUIDs on the same local start dates. On failure retain the count summary and allow retry.

### Seven-day detail

In Daily date details reuse the preceding seven local dates from the same history for a recorded load total. Require at least one scored session and no incomplete training day in that week. Exclude the matched date. This detail does not change the six-week classification.

### Loading and reuse

In details, read additional history on opening the tab. Today's [Daily report](0011-daily-report.md#load-refinement) checks load after its initial observations when at least three matched training dates have a possible follow-up before today. Missing follow-up readings do not change which dates are classified.

Reuse matched records and cached session scores, cancel pending batches on exit and retain completed classifications across horizon changes. All calculations stay on the phone. See [dailyLoad.ts](../../deja-vu-app/src/recall/dailyLoad.ts).

## Consequences

### Easier

- Labels adapt to recorded history. For example, 180 points falls above an upper quartile of 160 and within a later range of 140–220.

### Harder

- Relative workload cannot establish adaptation or readiness. Sport zone changes can reclassify past days.
- Missing sessions or uneven sensor coverage can bias both daily totals and comparison limits.
