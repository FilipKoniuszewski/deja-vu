# 5. Rank mornings using shared personal context

## Status
Accepted for on-device evaluation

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
    C --> F["If load is available, read earlier workouts in the background"]
    F --> G["Rescore all eligible dates with shared training data"]
    G --> H["Offer refined ranking"]
    E --> I["Active matches"]
    H -->|User selects training context| I
    I --> J["Summarize workouts on matched dates and changes after 1, 3 or 7 days"]
```

### Eligibility and time boundaries

Rank the preceding 365 local dates on demand. Require sleep and at least one valid [sleep-aligned HRV reading](0007-sleep-aligned-heart-metrics.md). Exclude a reference marked as still sleeping. Use the reference refresh time capped at noon as the local cutoff for each date. Restrict resting HR to samples ending by that cutoff. Require saved check-ins recorded and last edited by that time. Read ratings only for scoring. Exclude notes, same-day workouts, post-workout feedback and subsequent outcomes.

Calculate each baseline from its prior 28 calendar slots with at least 14 valid readings per metric. Read extra dates to support the oldest candidate. The historical sleep windows share the search cutoff, so sleep comparisons can differ from Daily. Current sport boundaries apply to earlier workouts.

### Feature scores

For a baseline-relative feature, calculate `100 × (value / personal mean − 1)` separately for each date. Compare the resulting percentages in percentage points. For example, 90 ms against a 100 ms baseline and 72 ms against an 80 ms baseline both yield −10%, so the HRV feature earns full credit.

For each shared feature use `1 / (1 + (difference / scale)^2)`. At a gap of one scale the feature earns half credit. Average features within groups, then calculate a weighted mean of available groups and multiply by 100. Drop missing features and redistribute their weights within the group. Drop an empty group and redistribute its weight across available groups.

| Group | Weight | Features and half-credit differences |
| --- | ---: | --- |
| Body | 35 | HRV deviation 15 percentage points, falling back to 8 ms when either baseline is missing (triple weight). Resting HR deviation 10 points. HRV change from the preceding three-day mean 20 points. |
| Sleep | 20 | Duration 60 minutes and deviation 15 percentage points (both double weight). Shortfall across three nights including this morning 90 minutes. |
| Training | 25 | Prior three-day and seven-day load 250 and 500 points (both double weight). Weekly change against the preceding four weeks 50 percentage points. Previous day's total minutes 60 and duration-weighted intensity one zone. Seven-day recorded session count four. |
| Check-in | 20 | Two rating steps for each of energy, soreness, motivation and feeling rested. |

The HRV trend requires all three preceding mornings. Sleep shortfall requires all three nights and equals `max(0, 3 × baseline sleep minutes − total minutes slept)`. The weekly load change uses the rounded percentage difference from the mean of four complete, non-overlapping weeks immediately before the latest week.

### Training coverage

Use load only for fully scored windows. A complete window contains at least one recorded workout and every workout starting in that window has a score and ends by the start of the morning date. An empty workout history cannot establish rest. Require a shared complete three-day or seven-day load window before using any training features. A session count alone has zero weight. Multiply the training weight by the fraction of feature weights observed on both dates, out of eight. For example, three-day points and weekly session count alone receive 3/8 of the nominal training weight before normalization.

When either side includes an estimated swim, halve the weight of each affected HR feature once. This applies to three-day and seven-day load, the weekly comparison including its baseline, and prior-day intensity. Session counts, durations and displayed points remain unchanged.

### Final ranking

Let B, S, T and C be the Body, Sleep, Training and Check-in scores from 0 to 1. Set wT to 25 times the supported training weight divided by 8, or zero without a shared load window. Set wC to 20 when both mornings have eligible check-ins and zero otherwise. Omit terms with zero weight.

```text
score = 100 × (35 × B + 20 × S + wT × T + wC × C) / (55 + wT + wC)
```

Return the morning ranking before reading individual workout heart series. Show one-line workout summaries from metadata and load full details only on expansion. Skip background scoring if the selected date lacks both load windows. Otherwise, offer the refined list when ready and keep the first list stable while reading. Cancel outstanding batches on dismissal. Reuse scored sessions by UUID and zone revision in memory until health data reloads. A missing check-in does not earn automatic agreement. Show the closest 20 results scoring at least 75 before rounding. Prefer more recent dates on ties. Use the same result set for follow-up summaries.

The refined pass scores every eligible morning again, including dates outside the initial top 20. A previously completed refinement can be reused on reopening. Switching follow-up dates never reranks the mornings.

### Worked example

The [missing ratings test](../../deja-vu-app/src/recall/__tests__/compare.test.js) uses a reference with 50 ms HRV, 420 minutes of sleep and four ratings of 1. Two earlier mornings have identical HRV and sleep. Neither has a usable training window or enough history for a baseline.

| Earlier morning | Body | Sleep | Check-in | Calculation | Score |
| --- | ---: | ---: | ---: | --- | ---: |
| 10 days ago, no ratings | 1 | 1 | Omitted | 100 × 55 / 55 | 100 |
| Yesterday, four ratings of 3 | 1 | 1 | 0.5 | 100 × (55 + 20 × 0.5) / 75 | 86.67 |

Both pass the cutoff. The older match ranks first because all observed features agree. Its score says nothing about how the athlete felt. A perfect score can therefore have sparse evidence. Check this case when evaluating the ranking on device.

## Implementation

- [Search and check-in cutoffs](../../deja-vu-app/src/recall/search.ts)
- [Feature weights, scoring and ordering](../../deja-vu-app/src/recall/compare.ts)
- [Personal baselines](../../deja-vu-app/src/health/baseline.ts) and [training windows](../../deja-vu-app/src/health/recentLoad.ts)
- [Follow-up calculations](../../deja-vu-app/src/recall/outcomes.ts)

## Consequences
The score is descriptive. The weights, scales and cutoff are provisional. Comparisons with fewer shared signals may rank highly. Show available group scores to make differences in coverage visible. Sample time cannot prove when a record first synced. Reassess coverage, performance and ranking on the athlete's device before drawing conclusions. All personal data stays on the phone.
