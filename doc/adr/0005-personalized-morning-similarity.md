# Personalized morning similarity

[All decisions](README.md) · **ADR 0005**

| Status | Date | Author(s) |
| --- | --- | --- |
| Accepted for on-device evaluation | 2026-12-15 | Filip Koniuszewski |

> **Decision** · Rank up to 20 mornings from the last 365 days. Only information available by the morning cutoff can influence similarity.

[Cutoffs](#eligibility-and-time-boundaries) · [Weights](#feature-scores) · [Ranking](#final-ranking) · [Example](#worked-example) · [Code](#implementation)

## Context

Fixed differences in milliseconds and minutes can miss comparable mornings after an athlete's baseline changes. Historical data coverage varies across workouts, heart measurements and check-ins.

## Decision

Use a deterministic score on the phone. A score of 85 describes similarity across shared measurements. It gives no probability of a good workout or recovery. The ranking needs no BFF, vector search or language model.

```mermaid
flowchart TD
    A["Selected morning"] --> B["Filter 365 earlier dates by sleep and HRV"]
    B --> C["Build a separate baseline for each date"]
    C --> D["Score body, sleep and paired morning ratings"]
    D --> E["Show up to 20 matches scoring at least 75"]
    C --> F["Read eligible sleep heart rates and prior workouts in the background"]
    F --> G["Rescore all eligible dates with available context"]
    G --> H["Cache refined ranking"]
    E --> I["Active matches"]
    H -->|Before first expansion or on reopening| I
    I --> J["Summarize workouts on matched dates and changes after 1, 3 or 7 days"]
```

### Eligibility and time boundaries

**Search window** · Rank the preceding 365 local dates automatically for today and on demand for earlier days. Require sleep and at least one valid [sleep-aligned HRV reading](0007-sleep-aligned-heart-metrics.md). Exclude references and candidates whose selected sleep reaches that date's cutoff. Omit those nights from HRV and sleep history features.

Carry the prior HRV average into [follow-ups](0012-hrv-recovery-context.md) without using later values for scoring.

**Health data** · Apply the reference snapshot clock time to sleep and resting HR on every date, capped at local noon. Resting HR samples must end by that time.

**Check-ins** · For ratings, extend the cutoff to the reference check-in edit time if later, still capped at local noon. Require saved entries recorded and last edited by the ratings cutoff. See [Daily startup](0011-daily-report.md). Read ratings only for scoring. Exclude notes, same-day workouts, post-workout feedback and subsequent outcomes.

**Baselines** · Calculate each baseline from its prior 28 calendar slots with at least 14 valid readings per metric. Read extra dates to support the oldest candidate. The historical sleep windows share the search cutoff, so sleep comparisons can differ from Daily. Current sport boundaries apply to earlier workouts.

### Feature scores

For a baseline-relative feature, calculate `100 × (value / personal mean − 1)` separately for each date. Compare the resulting percentages in percentage points. For example, 90 ms against a 100 ms baseline and 72 ms against an 80 ms baseline both yield −10%, so the HRV feature earns full credit.

For each shared feature use `1 / (1 + (difference / scale)^2)`. At a gap of one scale the feature earns half credit.

Average features within groups, then calculate a weighted mean of available groups and multiply by 100. Drop missing features and redistribute their weights within the group. Drop an empty group and redistribute its weight across available groups.

| Group | Weight | Half-credit differences |
| --- | ---: | --- |
| Body | 35 | HRV deviation 15 percentage points or 8 ms if either baseline is missing (triple weight). Resting HR deviation 10 points. Refined sleeping HR 5 bpm. Three-day HRV trend 20 points. |
| Sleep | 20 | Duration 60 minutes and deviation 15 percentage points (both double weight). Three-night shortfall 90 minutes. |
| Training | 25 | See the breakdown below. |
| Check-in | 20 | Two steps per rating for energy, soreness, motivation and feeling rested. |

| Training feature | Weight within group | Half credit |
| --- | ---: | ---: |
| Prior three-day load | 2 | 250 points |
| Prior seven-day load | 2 | 500 points |
| Weekly change | 1 | 50 percentage points |
| Previous day’s minutes | 1 | 60 minutes |
| Previous day’s duration-weighted intensity | 1 | One zone |
| Seven-day recorded session count | 1 | Four sessions |

The HRV trend requires all three preceding mornings. Sleep shortfall requires all three nights including this morning and equals `max(0, 3 × baseline sleep minutes − total minutes slept)`.

The weekly load change uses the rounded percentage difference from the mean of four complete, non-overlapping weeks immediately before the latest week.

### Sleeping HR in the refined ranking

Compare the rounded overnight means in bpm when each night has at least three valid readings from its selected heart rate source. The feature has weight one within Body, compared with three for HRV. A difference of 5 bpm earns half credit for this feature.

Missing or sparse readings leave it out. This threshold and scale are provisional. Three readings alone cannot establish even coverage across a night.

Use the same sleep intervals and morning cutoff as HRV. Query up to 21 overnight windows per HealthKit request and filter out wake breaks locally. Keep this independent of training coverage. Only the expanded match shows the difference, calculated as the earlier mean minus the reference mean.

### Training coverage

Use load only for fully scored windows. A complete window contains at least one recorded workout and every workout starting in that window has a score and ends by the start of the morning date. An empty workout history cannot establish rest.

Require a shared complete three-day or seven-day load window before using any training features. A session count alone has zero weight.

Multiply the training weight by the fraction of feature weights observed on both dates, out of eight. For example, three-day points and weekly session count alone receive 3/8 of the nominal training weight before normalization.

When either side includes an estimated swim, halve the weight of each affected HR feature once. This applies to three-day and seven-day load, the weekly comparison including its baseline, and prior-day intensity. Session counts, durations and displayed points remain unchanged.

### Final ranking

Let B, S, T and C be the Body, Sleep, Training and Check-in scores from 0 to 1. Set wT to 25 times the supported training weight divided by 8, or zero without a shared load window. Set wC to 20 when both mornings have eligible check-ins and zero otherwise. Omit terms with zero weight.

```text
similarity = 100 × (35 × B + 20 × S + wT × T + wC × C) / (55 + wT + wC)
```

### Coverage adjustment

First require an unrounded similarity of at least 75. For each eligible pair, scale the margin above 75 by the share of the reference context that the pair supports. Apply this adjustment before sorting and selecting 20 dates.

```text
paired weight = 55 + wT + wC
possible weight = paired weight when comparing the reference with itself
score = 75 + (similarity − 75) × paired weight / possible weight
```

Body and Sleep retain their combined 55 points. This first iteration adjusts for optional morning ratings and previous training only. An absent reference check-in creates no penalty.

Before training refinement both training weights are zero. During refinement both use the same completeness and swim rules.

No unsupported feature can push a candidate below the cutoff. The order and membership of the top 20 can change. This is a ranking heuristic for evaluation on device.

### Refinement and reuse

- **Initial results** · Return the morning ranking before reading individual workout heart series. Show one-line workout summaries from metadata and load full details only on expansion.
- **Background pass** · Start refinement when the Similar mornings sheet opens. Daily alone does not initiate refinement. Skip background scoring when the reference lacks both a usable Sleeping HR and a complete training window.
- **Freeze dates** · Apply the refined ranking automatically until the report or morning list opens. After that, keep the current dates fixed and reuse a completed refinement on reopening.
- **Cache** · Cancel outstanding batches on dismissal. Reuse scored sessions by UUID and zone revision in memory until health data reloads.
- **Ordering** · A missing check-in does not earn automatic agreement. Show the closest 20 results scoring at least 75 before rounding. Prefer more recent dates on ties. Use the same result set for follow-up summaries.

The refined pass scores every eligible morning again, including dates outside the initial top 20. A previously completed refinement can be reused on reopening. Switching follow-up dates never reranks the mornings.

### Worked example

The [missing ratings test](../../deja-vu-app/src/recall/__tests__/compare.test.js) uses a reference with 50 ms HRV, 420 minutes of sleep and four ratings of 1. Two earlier mornings have identical HRV and sleep. Neither has a usable training window or enough history for a baseline.

| Earlier morning | Body | Sleep | Check-in | Calculation | Score |
| --- | ---: | ---: | ---: | --- | ---: |
| 10 days ago, no ratings | 1 | 1 | Omitted | 75 + (100 − 75) × 55 / 75 | 93.33 |
| Yesterday, four ratings of 3 | 1 | 1 | 0.5 | 100 × (55 + 20 × 0.5) / 75 | 86.67 |

Both pass the cutoff. The older match ranks first because all observed features agree. Its score says nothing about how the athlete felt. If yesterday instead differs by one step on energy alone, its score is 98.67 and it ranks above the older morning. Verify this trade-off with actual check-ins before changing the cutoff.

### Implementation

- [Search and check-in cutoffs](../../deja-vu-app/src/recall/search.ts)
- [Feature weights, scoring and ordering](../../deja-vu-app/src/recall/compare.ts)
- [Personal baselines](../../deja-vu-app/src/health/baseline.ts) and [training windows](../../deja-vu-app/src/health/recentLoad.ts)
- [Follow-up calculations](../../deja-vu-app/src/recall/outcomes.ts)

## Consequences

### Easier

- All personal data stays on the phone. Showing paired differences while keeping group scores internal helps explain similarity.

### Harder

- The score is descriptive. It cannot establish sleep quality or recovery. Comparisons with fewer shared signals may rank highly.
- Sample time cannot prove when a record first synced. Weights, scales and cutoff remain provisional. Reassess coverage, performance and ranking on the athlete’s device.
