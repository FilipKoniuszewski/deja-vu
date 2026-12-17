# Choosing the report writer

[All decisions](README.md) · **ADR 0015**

| Status | Date | Author(s) |
| --- | --- | --- |
| Accepted for fictional trials | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Use GPT-6.2 Sol with prompt C for supported examples. Keep a local fallback for insufficient evidence.

## Context

The writer needs to summarize personal experience without inferring readiness or inventing relationships between different samples.

Production data transfer and automated publication remain outside this decision.

## Decision

| Setting | Choice |
| --- | --- |
| Model | `gpt-6.2-sol` |
| Reasoning | Low |
| Prompt | C · Endurance coach with personal context |
| Length | Two paragraphs, 45–60 words, maximum 85 |

The exact prompt is composed by [instructionsFor](../../deja-vu-bff/src/trial/prompts.ts) from the coaching perspective, [shared brief](../../deja-vu-app/scripts/reportScenarios.ts) and personalization instructions. Reject empty or oversized responses.

### Writing rules

Describe one useful contrast today, what training felt like and one next-morning observation. Use explicit joint counts for overlap. Preserve session and day units. Current score levels and historical changes answer different questions. Never infer causes, prescribe training or predict recovery.

### Fallback

The [selected trial](../../deja-vu-bff/src/trial/compare.ts) returns a local count summary when weekly load is incomplete or there are no eligible workout or next-morning observations. This conservative guard applies only to the trial.

A missing load measurement does not establish a missing workout. Reassess omission of just the incomplete field before production.

### Evidence

[All 18 live outputs](../plan/openai-prompts.json) used the same six fictional inputs per arm, the same model, a 1,024-token output limit and rotated order. Each combination ran once. Review priorities were factual support and absence of advice, followed by relevance and brevity.

| Arm | Instructions | Mean words | Estimated USD for six calls |
| --- | --- | --- | --- |
| A | Original brief | 78.5 | 0.0136901 |
| B | A plus professional endurance coach | 80.0 | 0.0138725 |
| C | B plus personal context, evidence limits and shorter target | 60.7 | 0.0167158 |

All passed the length check. No prescription or prediction was observed. Costs use the trial's standard token rates. The role alone did not shorten the reports. C changed multiple instructions, so its advantage cannot be attributed to the role alone.

### Scenario review

- **Doubles** · All arms distinguished 13 ratings from 7 rated days. C compressed the wording enough that 7 days could be misread as covering all 14 sessions.
- **High HRV** · All arms distinguished the 37% deviation today from three joint changes in six historical pairs.
- **Short sleep** · B and C retained the three consecutive days of hard workouts. A omitted them.
- **Motivation** · Only two pairs overlapped. C chose the supported rested comparison without attempting to interpret the intersection.
- **Missing data** · A described the gaps most clearly. B overlooked the available one-workout grouping. C blurred the difference between incomplete load and incomplete workout records. This motivated the local guard.
- **Mixed ratings** · C preserved the four versus four split and unchanged rested scores. B claimed that all four harder sessions were disappointing. The input supplied no joint disappointment count. That inference was unsupported even though the fixture happened to match it.

C is the preferred starting point. Another draw can still overinterpret evidence. Check each claim before display. The offline checks exercise prompt selection and routing, not semantic correctness. The selected route was tested offline after the live comparison.

### Reproduction

Run from the BFF. Both commands use paid fictional requests independently of HTTP routes, Daily and HealthKit.

| Command | Scope |
| --- | --- |
| `bun run trial:openai --prompts` | All 18 comparisons |
| `bun run trial:openai --selected` | Chosen writer on eligible examples |

See [the data boundary](0002-mobile-bff.md) and [report context](0014-report-context.md).

## Consequences

### Easier

- Prompt C and the evidence rules let us refine report writing while keeping [report feedback](0016-report-feedback.md) independent of the model provider.

### Harder

- **Model constraint** · [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) does not support fine-tuning. OpenAI [closed self-service fine-tuning](https://developers.openai.com/api/docs/deprecations) on 2026-12-15.
- A future fine-tuning experiment needs a compatible model and a separately reviewed dataset. Follow the [comparison and replacement plan](../plan/report-feedback.md) before switching writers.
