# Versioned report context

[All decisions](README.md) · **ADR 0014**

| Status | Date | Author(s) |
| --- | --- | --- |
| Fictional examples · Version 1 | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Give the writer eligible observations and source tokens. Resolve dates locally.

## Context

The first writing trial needs reproducible evidence for athletes with different amounts of history. Each claim needs a denominator and traceable sources.

## Decision

Use [ReportContextV1](../../deja-vu-app/src/recall/reportContext.ts) as the input for the first writing experiment. The [fictional generator](../../deja-vu-app/scripts/fictionalProfiles.ts) prints both examples as JSON. No model, network, device store or HealthKit access is involved. The app does not invoke this builder.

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

Each source token identifies a matched morning within one example. Training repeats a token for multiple rated sessions on a day. Recovery tokens imply the following calendar morning as well. The local date lookup stays outside the JSON. Omit notes, workout identifiers, timestamps and match scores.

The context still contains sensitive information if populated from real data. Only the fictional generator is in scope. Revisit consent, authentication, transport, data scope and retention before any personal data leaves the phone.

### Acceptance examples for v5.3

- **New athlete** · Three matched mornings have HRV pairs. Mention the small sample if using HRV. One paired check-in and one rated session cannot support patterns.
- **Established athlete** · Eight matches span 105 days. Five of seven rated hard sessions felt harder than expected. Four were also satisfying. Among six shared morning pairs, HRV rose while feeling less rested on three occasions. Only five shared pairs have a prior average. Avoid implying that all seven HRV pairs had check-ins or that the workout caused a change.

## Consequences

### Easier

- Version 1 makes next-morning HRV and ratings comparable across fictional writing trials.

### Harder

- Longer horizons, session-level examples and generated copy remain outside this contract.
- Bump the version if field meanings or denominators change.
