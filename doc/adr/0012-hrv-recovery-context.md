# HRV against a fixed prior average

[All decisions](README.md) · **ADR 0012**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Compare both readings against the same earlier average. Keep the number of eligible pairs visible.

## Context

Selecting unusually high mornings can produce large subsequent decreases even in [synthetic data without a training effect](../research/recovery-audit.md). Load groups can also start at different levels. A decrease alone says little about where the next reading ended relative to the athlete's earlier readings.

Extends [Daily](0011-daily-report.md) and [morning similarity](0005-personalized-morning-similarity.md).

## Decision

### Pairing

Keep the same ranked dates for every horizon. Pair complete positive overnight SDNN values on the matched date and exactly 1, 3 or 7 local days later, strictly before the reference date. Never substitute a later reading.

Apply [sleep completeness](0007-sleep-aligned-heart-metrics.md) independently to both sides. Count each date once, including zero changes. Compute mean change from individual differences before display rounding.

### Baseline and calculation

Reuse the matched morning's existing HRV baseline B. Require at least 14 valid nightly means across the preceding 28 local dates. Exclude the match and everything after it. Use the same B for both readings and all horizons.

Calculate `100 × (reading − B) / B` per reading, then average the unrounded percentages across eligible pairs with equal weight.

A pooled mean would give different weights to periods with different baselines. A rolling follow-up baseline could include the very period being examined.

### Display rules

Show a relative summary with at least three eligible pairs and its own denominator. In Daily, lead with next-morning deviation only when every HRV pair in the selected group has a baseline. Otherwise keep mean change in ms.

Expansion retains the raw change and any qualifying relative comparison. Load details and follow-up details expose the underlying dates. Never restrict the raw group or change its ranking to improve baseline coverage.

**HRV by load** · For Daily HRV by load, use one unit across the entire list. Lead with mean next-morning deviations only when every pair in every displayed group has a baseline. Otherwise show mean changes in ms for all groups.

This prevents mixing units or silently dropping dates. Keep mean changes in ms and eligible baseline summaries available on expansion.

## Consequences

### Easier

- Both readings share a reference without additional HealthKit reads. Percentages measure distance from the earlier average.

### Harder

- The percentage is neither a change since training nor a statistical adjustment for selection. Groups can differ in starting HRV, sample coverage, previous load and other circumstances.
- These observations cannot establish a training effect, prescribe a session or predict recovery.
