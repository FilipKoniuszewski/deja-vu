---
name: ai-evaluation
description: Evaluate the factual accuracy and usefulness of Déjà Vu morning reports, compare model or prompt variants on matched scenarios, and curate reviewed examples for future fine-tuning.
---

# Evaluate morning reports

Use the [evidence rules](../../../doc/adr/0009-report-observations.md), [report contract](../../../doc/adr/0014-report-context.md) and [writer decision](../../../doc/adr/0015-report-writing.md) for the version under review.

## Establish the expected result

Before reading the drafts, identify the most useful observation for each scenario, the evidence needed to support it, and at least one tempting inference the data cannot justify. Allow different valid wording and observations.

Start offline with the saved trials in `doc/experiments/ai/openai-*.json` and their reviews, such as the [prompt comparison](../../../doc/experiments/ai/openai-prompts.md). Match each result to its profile, prompt variant and revision. Reconstruct the writer's input from [original profiles](../../../deja-vu-app/scripts/reportTrial.ts) or [extended scenarios](../../../deja-vu-app/scripts/reportScenarios.ts) and the historical prompt builder via `git show efa5db2:deja-vu-bff/src/trial/prompts.ts`. If the historical payload cannot be verified, label the reconstruction and limit the conclusion accordingly.

## Check the evidence

Break the report into individual claims. For each disputed claim, quote the phrase, identify the input fields and explain the smallest correction. Distinguish contradictions, unsupported inferences and accurate but misleading wording.

| Check        | Failure to catch                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| Time         | Treating matched workouts as today's sessions or a historical change as today's score                         |
| Population   | Confusing workouts, rated workouts, training days and paired mornings                                         |
| Overlap      | Claiming two outcomes occurred together from separate totals                                                  |
| Physiology   | Equating rising HRV with recovery or interpreting lower soreness as worse                                     |
| Missing data | Treating an unmeasured load as no workout, or a missing score as zero                                         |
| Scope        | Inferring causes, predicting readiness, prescribing training or explaining why dates matched without evidence |

### Calibration case

Check whether a conclusion follows from **all** supplied constraints. Try constructing two assignments consistent with the input that would produce different answers.

- With only four harder sessions and four disappointed ratings among eight workouts, the overlap could be zero through four.
- In the saved mixed scenario, all eight also have satisfaction ratings, none are neutral, and zero harder sessions are satisfying. All four harder sessions must therefore be disappointing.

Distinguish a logically forced result from an explicit joint count. If the prompt requires an explicit count, flag the instruction mismatch separately from factual accuracy. Never fill gaps using hidden fixture data.

## Compare variants

- Keep scenario inputs fixed. Record model, prompt, context version and generation settings. Blind the review where practical. Note confounded changes and avoid reliability claims from one draw.
- Reject factual errors and unsupported claims before judging style. Check whether each grounded draft helps the athlete understand what they did and how it went. Favor relevant contrasts, plain language and minimal repetition of visible metrics.
- Report attempts, transport failures, rejected drafts, local fallbacks and usable model responses separately. Compare cost per usable response including failed attempts with known charges. Flag missing usage. Include latency and length alongside concrete examples.
- Recommend a variant only when the evidence supports it. Otherwise name the smallest additional test that would resolve the uncertainty.

## Paid runs and training examples

Before a live trial, confirm [approval for the planned scope](../../../AGENTS.md#always) and review the [writer](../../../deja-vu-bff/src/private/writer.ts), request count, cost estimate and stopping conditions. The comparison CLI was retired. Use only fictional inputs and server-side credentials. Preserve failures and avoid automatic paid retries.

For [dataset preparation](../../../doc/plan/report-feedback.md), retain the input, provenance, expected and forbidden claims, reviewed answer and rationale. Keep related scenario variants in the same split to prevent test leakage. A useful vote still requires factual review. Dismissals are unrated. Keep personal records out of fixtures. Training and deployment require separate authorization.
