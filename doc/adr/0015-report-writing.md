# 15. Choose a constrained endurance coaching prompt for fictional reports

Accepted for writing experiments on 2026-12-17. Production data transfer and automated publication remain outside this decision.

## Decision

Use GPT-6.2 Sol with low reasoning effort and variant C for supported fictional reports. The exact prompt is composed by [instructionsFor](../../deja-vu-bff/src/trial/prompts.ts) from the coaching perspective, [shared brief](../../deja-vu-app/scripts/reportScenarios.ts) and personalization instructions. Keep the two-paragraph format, target 45–60 words and reject empty responses or more than 85 words.

Describe one useful contrast today, what training felt like and one next-morning observation. Use explicit joint counts for overlap. Preserve session and day units. Current score levels and historical changes answer different questions. Never infer causes, prescribe training or predict recovery.

The [selected trial](../../deja-vu-bff/src/trial/compare.ts) returns a local count summary when weekly load is incomplete or there are no eligible workout or next-morning observations. This conservative guard applies only to the trial. A missing load measurement does not establish a missing workout. Reassess omission of just the incomplete field before production.

## Evidence

[All 18 live outputs](../plan/openai-prompts.json) used the same six fictional inputs per arm, the same model, a 1,024-token output limit and rotated order. Each combination ran once. Review priorities were factual support and absence of advice, followed by relevance and brevity.

| Arm | Instructions | Mean words | Estimated USD for six calls |
| --- | --- | --- | --- |
| A | Original brief | 78.5 | 0.0136901 |
| B | A plus professional endurance coach | 80.0 | 0.0138725 |
| C | B plus personal context, evidence limits and shorter target | 60.7 | 0.0167158 |

All passed the length check. No prescription or prediction was observed. Costs use the trial's standard token rates. The role alone did not shorten the reports. C changed multiple instructions, so its advantage cannot be attributed to the role alone.

- Doubles. All arms distinguished 13 ratings from 7 rated days. C compressed the wording enough that 7 days could be misread as covering all 14 sessions.
- High HRV. All arms distinguished the 37% deviation today from three joint changes in six historical pairs.
- Short sleep. B and C retained the three consecutive days of hard workouts. A omitted them.
- Motivation. Only two pairs overlapped. C chose the supported rested comparison without attempting to interpret the intersection.
- Missing data. A described the gaps most clearly. B overlooked the available one-workout grouping. C blurred the difference between incomplete load and incomplete workout records. This motivated the local guard.
- Mixed ratings. C preserved the four versus four split and unchanged rested scores. B claimed that all four harder sessions were disappointing. The input supplied no joint disappointment count. That inference was unsupported even though the fixture happened to match it.

C is the preferred starting point. Another draw can still overinterpret evidence. Check each claim before display. The offline checks exercise prompt selection and routing, not semantic correctness. The selected route was tested offline after the live comparison.

## Reproduction

In the BFF, `bun run trial:openai --prompts` repeats the 18 paid comparisons. `bun run trial:openai --selected` runs the chosen writer on the eligible fictional examples. Both are separate from HTTP routes, Daily and HealthKit. See [the data boundary](0002-mobile-bff.md) and [report context](0014-report-context.md).
