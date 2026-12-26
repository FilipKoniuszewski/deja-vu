# Prompt comparison on GPT-6.2 Sol · 2026-12-17

Evidence for [ADR 0015](../../adr/0015-report-writing.md). [All 18 live outputs](openai-prompts.json) used the same six [fictional scenarios](openai-scenarios.md) per arm, the same model, a 1,024-token output limit and rotated order. Each combination ran once. Review priorities were factual support and absence of advice, followed by relevance and brevity.

| Arm | Instructions                                                | Mean words | Estimated USD for six calls |
| --- | ----------------------------------------------------------- | ---------- | --------------------------- |
| A   | Original brief                                              | 78.5       | 0.0136901                   |
| B   | A plus professional endurance coach                         | 80.0       | 0.0138725                   |
| C   | B plus personal context, evidence limits and shorter target | 60.7       | 0.0167158                   |

All passed the length check. No prescription or prediction was observed. Costs use the trial's standard token rates. The role alone did not shorten the reports. C changed multiple instructions, so its advantage cannot be attributed to the role alone.

## Scenario review

- **Doubles** · All arms distinguished 13 ratings from 7 rated days. C compressed the wording enough that 7 days could be misread as covering all 14 sessions.
- **High HRV** · All arms distinguished the 37% deviation today from three joint changes in six historical pairs.
- **Short sleep** · B and C retained the three consecutive days of hard workouts. A omitted them.
- **Motivation** · Only two pairs overlapped. C chose the supported rested comparison without attempting to interpret the intersection.
- **Missing data** · A described the gaps most clearly. B overlooked the available one-workout grouping. C blurred the difference between incomplete load and incomplete workout records. This motivated the local guard.
- **Mixed ratings** · C preserved the four versus four split and unchanged rested scores. B correctly inferred that all four harder sessions were disappointing. All eight sessions had satisfaction ratings, none were neutral and zero harder sessions were satisfying. The count was logically determined even though the input had no direct field for it.

**Review correction** · The initial review overlooked the zero counts and incorrectly marked B’s inference as unsupported. C remains the shorter option. This case provides no evidence of a factual advantage over B.

## Archived runner

The comparison CLI was retired after model selection. Inspect the last implementation with `git show efa5db2:deja-vu-bff/src/trial/compare.ts`. Check the original revision before reconstructing historical inputs. New paid runs require separate approval.
