# Versioned report context

[All decisions](README.md) · **ADR 0014**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Give the writer eligible observations and source tokens. Resolve dates locally.

## Context

The first writing trial needs reproducible evidence for athletes with different amounts of history. Each claim needs a denominator and traceable sources.

## Decision

Use [ReportContextV1](../../deja-vu-app/src/recall/reportContext.ts) as the input for the first writing experiment. The [fictional generator](../../deja-vu-app/scripts/fictionalProfiles.ts) prints both examples as JSON. No model, network, device store or HealthKit access is involved. The [Daily adapter](../../deja-vu-app/src/recall/dailyReport.ts) can assemble the same contract locally on demand. Only tests exercise the adapter. Rendering Daily never builds or sends a writer request.

From `deja-vu-app` run

```sh
TZ=Europe/Warsaw bun scripts/report-examples.ts
```

### Scope

Start with fixed, distinct earlier matches. Compare only the next calendar morning before the reference date. Include reference measurements, optional scores and the previous seven days of recorded load. A partial load is a subtotal.

Training uses the most covered eligible intensity across matched sessions. Recovery uses its own selected group of in-range days. Never infer that these groups coincide.

### Coverage

Apply [eligibility](0009-report-observations.md#report-eligibility) separately to each claim. Retain counts for coverage, even when a result stays in details. Only headline and caveat candidates carry outcomes.

A caveat must accompany the claim. Use joint counts for co-occurrence and preserve the separate subset with prior averages. The baseline uses the matched morning's preceding 28 days.

### Local sources

Each source token identifies a matched morning within one example. Training repeats a token for multiple rated sessions on a day. Recovery tokens imply the following calendar morning as well. The local date lookup stays outside the JSON. Version 1 omits notes, workout identifiers, timestamps and match scores.

The context still contains sensitive information if populated from real data. The adapter uses the cached day and requested revision, the same selected group and the current feedback revision. It accepts a weekly summary from the caller and uses the eligible reference check-in from search. Daily omits resting HR. It cannot infer all classified sessions from rated workouts alone. Unread totals stay unknown.

Use only fictional examples in writing trials. Revisit consent, authentication, transport, data scope and retention before any personal data leaves the phone.

### Version 2 · Optional notes

The [context builder](../../deja-vu-app/src/recall/reportContextV2.ts) applies the [consent and scope rules](0019-private-ai-reports.md#consent-and-scope) to a fixed snapshot. It needs a saved or explicitly skipped check-in. A late save or edit contributes only a later update with a local clock time. Incomplete weekly load is omitted.

Morning tokens identify matches, check-in tokens distinguish shared entries on adjacent dates and workout tokens identify individual sessions. Only the context is writer input. The three lookup maps remain local. The listed experiences may be a subset of the aggregate sample or belong to another group. Use [individual experiences](0015-report-writing.md#fallback) separately from aggregate claims.

See the [paired note trial](../experiments/ai/note-trial.md). The [Daily adapter](../../deja-vu-app/src/recall/dailySnapshot.ts) extends the cached groups for the same search revision. It reads additional ratings and notes in batches when an individual experience or approved note is needed. It never reclassifies training from partial workout metadata.

Optional `followUps` summarize changes from fixed matched dates to exactly 3 or 7 local days later, strictly before the reference date. Each horizon has its own selected group. Count higher, lower and unchanged pairs separately for each eligible metric. Require three or more pairs covering at least half the eligible group. Preserve estimated load qualifiers. Never infer overlap between windows.

### Acceptance examples

- **New athlete** · Three matched mornings have HRV pairs. Mention the small sample if using HRV. One paired check-in and one rated session cannot support patterns.
- **Established athlete** · Eight matches span 105 days. Five of seven rated hard sessions felt harder than expected. Four were also satisfying. Among six shared morning pairs, HRV rose while feeling less rested on three occasions. Only five shared pairs have a prior average. Avoid implying that all seven HRV pairs had check-ins or that the workout caused a change.

## Consequences

### Easier

- Version 1 makes next-morning HRV and ratings comparable across fictional writing trials.

### Harder

- Longer horizons, session-level examples and generated copy remain outside the v1 contract.
- Bump the version if field meanings or denominators change.
