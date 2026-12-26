# Personalized morning similarity

[All decisions](README.md) · **ADR 0005**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-15 | Filip Koniuszewski |

> **Decision** · Rank up to 20 mornings from the last 365 days. Only information available by the morning cutoff can influence similarity.

## Context

Fixed differences in milliseconds and minutes can miss comparable mornings after an athlete's baseline changes. Historical coverage varies across workouts, heart measurements and check-ins.

## Decision

Use a deterministic score on the phone. A score of 85 describes similarity across shared measurements. It is not a probability of a good workout or recovery. No BFF, vector search or language model is involved.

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

- **Search window** · Search the preceding 365 local dates, automatically for today and on request for earlier days. Require sleep and at least one valid [sleep-aligned HRV reading](0007-sleep-aligned-heart-metrics.md). Exclude dates whose selected sleep reaches the cutoff and leave those nights out of HRV and sleep history.
- **Health cutoff** · Apply the reference snapshot clock time to sleep and resting HR on every date, capped at local noon. Resting HR samples must end by then.
- **Ratings cutoff** · Extend to the reference check-in edit time if later, still capped at noon. Entries must be recorded and last edited by the cutoff. Use ratings only. Exclude notes, same-day workouts, workout feedback and later outcomes.
- **Baselines** · Use each date's preceding 28 calendar days with at least 14 valid readings per metric. Historical sleep windows share the search cutoff, so they can differ from Daily. Current sport zones apply to earlier workouts.

### Feature scores

A baseline-relative feature is `100 × (value / personal mean − 1)` per date, compared in percentage points. For example, 90 ms against 100 ms and 72 ms against 80 ms both give −10%, so HRV earns full credit.

Each shared feature scores `1 / (1 + (difference / scale)^2)`, so a gap of one scale earns half credit. Average features within a group, then take the weighted mean of available groups. Missing features and empty groups redistribute their weight.

| Group    | Weight | Half-credit differences                                                                                                                                            |
| -------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Body     |     35 | HRV deviation 15 points, or 8 ms without both baselines (triple weight). Resting HR deviation 10 points. Refined sleeping HR 5 bpm. Three-day HRV trend 20 points. |
| Sleep    |     20 | Duration 60 minutes and deviation 15 points (both double weight). Three-night shortfall 90 minutes.                                                                |
| Training |     25 | See below.                                                                                                                                                         |
| Check-in |     20 | Two steps per rating for energy, soreness, motivation and feeling rested.                                                                                          |

The HRV trend needs all three preceding mornings. The sleep shortfall needs all three nights and equals `max(0, 3 × baseline sleep minutes − total minutes slept)`.

| Training feature                                                    | Weight within group |          Half credit |
| ------------------------------------------------------------------- | ------------------: | -------------------: |
| Prior three-day load                                                |                   2 |           250 points |
| Prior seven-day load                                                |                   2 |           500 points |
| Weekly change against the mean of the four preceding complete weeks |                   1 | 50 percentage points |
| Previous day’s minutes                                              |                   1 |           60 minutes |
| Previous day’s duration-weighted intensity                          |                   1 |             One zone |
| Seven-day recorded session count                                    |                   1 |        Four sessions |

### Sleeping HR in the refined ranking

Compare rounded overnight means when each night has at least three valid readings from its selected source. Otherwise leave the feature out. Use the same sleep intervals and cutoff as HRV, independently of training coverage. Only the expanded match shows the difference, as the earlier mean minus the reference mean. The threshold and scale are provisional. Three readings cannot establish even coverage across a night.

### Training coverage

A complete window contains at least one recorded workout. Every workout starting in it must have a score and end before the morning date. An empty history cannot establish rest.

- Use training features only with a shared complete three-day or seven-day load window. A session count alone has zero weight.
- Scale the training weight by the share of feature weights observed on both dates, out of eight.
- When either side includes an estimated swim, halve each affected HR feature once: both load windows, the weekly change and prior-day intensity.

### Final ranking

B, S, T and C are the group scores from 0 to 1. wT is 25 × supported training weight / 8, or zero without a shared load window. wC is 20 when both mornings have eligible check-ins, otherwise zero.

```text
similarity = 100 × (35 × B + 20 × S + wT × T + wC × C) / (55 + wT + wC)
score      = 75 + (similarity − 75) × (55 + wT + wC) / possible weight
```

The possible weight is the paired weight of the reference compared with itself. Require an unrounded similarity of at least 75, then apply the coverage adjustment before sorting. An absent reference check-in creates no penalty, and no unsupported feature can push a candidate below the cutoff. Show the closest 20. When adjusted scores are exactly equal before rounding, prefer the morning with more shared features used in the score, then the more recent date. Count each scored term once regardless of weight. Raw and baseline-relative HRV are alternatives, so either counts once. Resting HR without both baselines and training without a shared load window add nothing to the count.

### Refinement and reuse

- **Initial results** · Return the ranking before reading workout heart series, with one-line summaries from metadata. Before refinement both training weights are zero.
- **Background pass** · Daily automatically rescores every eligible date, including those outside the initial 20. Historical searches start on demand. Allow six seconds for this additional pass, then keep the initial ranking for the current snapshot. Skip it when the reference has neither usable Sleeping HR nor a complete training window.
- **Freeze dates** · Apply the refined ranking until the report or morning list opens, then keep the dates fixed. Follow-up horizons never rerank.
- **Cache** · Cancel pending batches when the search becomes inactive. Reuse session scores by UUID and zone revision until health data reloads, and a completed refinement on reopening.

### Worked example

In the [missing ratings test](../../deja-vu-app/src/recall/__tests__/compare.test.js) the reference has four ratings of 1. Two earlier mornings have identical HRV and sleep, no training window and no baseline.

| Earlier morning              | Calculation                | Score |
| ---------------------------- | -------------------------- | ----: |
| 10 days ago, no ratings      | 75 + (100 − 75) × 55 / 75  | 93.33 |
| Yesterday, four ratings of 3 | 100 × (55 + 20 × 0.5) / 75 | 86.67 |

The older match ranks first because everything observed agrees. If yesterday differed only by one step on energy it would score 98.67 and rank first. Verify this trade-off with real check-ins before changing the cutoff.

### Implementation

[Search and cutoffs](../../deja-vu-app/src/recall/search.ts) · [Scoring and ordering](../../deja-vu-app/src/recall/compare.ts) · [Baselines](../../deja-vu-app/src/health/baseline.ts) · [Training windows](../../deja-vu-app/src/health/recentLoad.ts) · [Follow-ups](../../deja-vu-app/src/recall/outcomes.ts)

## Consequences

### Easier

- All personal data stays on the phone. Paired differences explain a match while group scores stay internal.

### Harder

- The score is descriptive and cannot establish sleep quality or recovery. Matches with fewer shared signals may rank highly.
- Sample times cannot prove when a record synced. Weights, scales and the cutoff are provisional until evaluated on the athlete’s device.
