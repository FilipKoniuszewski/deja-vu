# Déjà Vu · Resume the morning report

**Handoff · 17 December 2026 · v5.4 in progress**

> Resume the Daily morning report redesign where we paused before the agent skills work. Start with one compact, testable layout change. Keep the existing local report usable throughout. Discuss the result with Filip in Polish before moving on.

## First five minutes

1. Read [AGENTS.md](../../AGENTS.md), [current state](current-state.md) and [agent context](agent-context.md). Run `git status -sb` and `git log --oneline origin/main..HEAD`. The current checkout takes precedence over this snapshot.
2. Open [SimilarMornings.tsx](../../deja-vu-app/src/recall/SimilarMornings.tsx), especially DailySummary and Observation, then [dailyReport.ts](../../deja-vu-app/src/recall/dailyReport.ts). Check the existing [Daily tests](../../deja-vu-app/src/recall/__tests__/dailyReport.test.js).
3. Review [the chosen writer](../adr/0015-report-writing.md) and examples of variant C in [the saved trial](openai-prompts.json). Use them to judge length and hierarchy. Never show a fictional report as the athlete’s actual history.

At handoff, local main was five commits ahead of origin/main. The last product commit was `ce9842d`. The subsequent skills commit was `78147fa`. There were also uncommitted skill and ADR edits. Preserve them and keep product work separate. The skills and repository TODOs are a separate workstream.

## Why this app exists

Filip is a triathlete. The report should help him answer **“Have I felt like this before? What did I do, and how did it go?”** He wants to understand his own history within seconds of opening Daily. Surface something he might miss by reading individual numbers.

A useful fictional example is “Of the 5 workouts that felt harder than expected, 4 still left you satisfied.” That needs both answers from the same workouts. A second example is “On 3 of 6 mornings with both measures, HRV rose while you felt less rested.” That needs the exact same date pairs. Neither statement establishes a training effect or predicts today’s outcome.

## Where the original plan stands

| Stage | State at handoff |
| --- | --- |
| v5.1 · Evidence | Local observations cover training, all four morning ratings, HRV, prior averages and shared pairs. [Eligibility rules](../adr/0009-report-observations.md#report-eligibility) are provisional. |
| v5.2 · Context | [ReportContextV1](../adr/0014-report-context.md) packages fictional inputs for a writer. Exact dates stay in a separate lookup. This builder has no production caller in Daily. |
| v5.3 · AI trials | Real OpenAI calls ran from a BFF command on fictional data. Sol with prompt C is the chosen starting point. |
| **v5.4 · Current** | Finish the short report layout, evidence hierarchy, sparse states and local fallback. Verify on iPhone. |
| v6 · Pending | Design and implement the private, authenticated path for real reports after the data-boundary decision. |
| Later | Collect optional usefulness ratings, review examples and evaluate a fine-tunable challenger. |

## v5.4 · The next change

**Already visible in Daily → Morning Report**

- The headline counts similar mornings. A separate line counts recorded workouts and distinct workout days once metadata arrives.
- Training can show satisfaction among the harder-than-expected sessions when the feedback read completed. The next morning summarizes eligible recovery observations.
- A previous experiment added expandable evidence dates to The next morning. Filip explicitly rejected it and we removed it. Keep Training and The next morning free of inline source lists. Only clipped prose needs a read-more chevron. Keep supporting dates and sessions in Explore similar mornings.
- The average HRV comparison and HRV by load have their own controls. The decision above concerned the narrative rows. Preserve those existing controls unless the owner chooses a different design.

**Suggested first slice for the new session**

Use the existing dark card, type scale and spacing to make a brief narrative the primary content. Keep one clear path to Explore. Check how a 45–60 word example fits alongside the existing local summary using separate preview states. Avoid repeating sleep, load and scores already visible nearby. Do not label local text as AI-generated.

Check today and an earlier selected date, two workouts in one day, missing ratings, no matches, incomplete data, large text, VoiceOver and reduced motion. Keep the shared skeleton aligned with loaded content. Preserve visible data on refresh and avoid scroll jumps. Earlier dates retain Find similar mornings on demand. The saved check-in has a neutral chevron and a distinct card only today.

Stop for iPhone feedback after this slice. No final production layout or feedback control has been approved yet.

## What the AI experiment established

- [First model trial](openai-trial.md) compared Luna, Terra and Sol on two profiles. [Six harder scenarios](openai-scenarios.md) covered double sessions, high HRV with poor rest, short sleep after hard training, motivation versus energy, missing data and mixed ratings.
- The [A/B/C trial](openai-prompts.json) used GPT-6.2 Sol with low reasoning effort. A used the original brief, B added an endurance coach perspective and C added personal context and stricter evidence guidance. C averaged 60.7 words versus 78.5 and 80. Each combination ran once. This supports an editorial preference, not a reliability guarantee.
- **Correction from the last conversation** · B’s conclusion about four disappointing hard sessions followed logically from all the supplied counts, including zeros. See the [prompt comparison](openai-prompts.md#scenario-review). Do not repeat the earlier claim that B fabricated this result.
- C confused incomplete load measurement with incomplete workout records in one sparse case. The selected trial uses a local count summary for incomplete weekly load or no eligible observations. Revisit that guard before production. It is separate from today’s on-device report.
- Inspect [prompt composition](../../deja-vu-bff/src/trial/prompts.ts), [scenario inputs](../../deja-vu-app/scripts/reportScenarios.ts) and [the trial runner](../../deja-vu-bff/src/trial/compare.ts). Local tests cover routing and format. The semantic review was manual. Saved results are sufficient for layout work. Live trials incur charges and require authorization.

## v6 · What remains before personal reports

**Today’s boundary** · The Expo app reads HealthKit on the iPhone. Matching, personal observations and the Daily summary run locally. SecureStore holds check-ins and workout feedback. The BFF serves a fictional demo. Its trial command can call OpenAI. There is no live mobile AI report endpoint, personal upload or report-rating database.

Recommended order for the next design decisions:

1. **Privacy first** · Follow [ADR 0002](../adr/0002-mobile-bff.md). Decide whether personal data may leave the device, with explicit consent, minimal scope, authentication, TLS, logging controls, retention and deletion. Keep keys server-side. The fictional trials do not authorize any personal upload.
2. **Evidence boundary** · Derive a minimal versioned payload from the same selected snapshot as Daily. Exclude notes, raw records, workout identifiers and unnecessary dates. Keep source resolution local. Group tokens alone cannot identify the exact subset behind a joint claim.
3. **Reliability** · Validate counts, units, time windows and overlap against local evidence before display. Reject unsupported causal claims, prescriptions and predictions. Keep the local report on unavailable, invalid, offline or stale responses.
4. **Cost and freshness** · Consider caching by relevant input, date, model and prompt version. Reopening unchanged data should reuse the report. Invalidate on meaningful changes. Measure latency and cost before committing to a policy.

These are proposed steps. There is no authorization here to deploy, upload private data or start paid work.

## Feedback and possible fine-tuning

The agreed future interaction is **Was this useful?　👍　👎　Dismiss** below an AI report. A positive vote saves the exact report and minimal evidence snapshot privately with model, prompt and context versions. Keep negative feedback separate. Dismiss hides the prompt for that version and leaves it unrated. The local fallback has no model feedback row.

A vote signals usefulness. Verify factual accuracy separately. Training on personal examples needs its own permission. Prefer fictional or reviewed examples, include difficult cases and keep related variants out of the held-out test set.

At the decision date, Sol did not support fine-tuning. When reviewed data covers enough real use cases, recheck provider support and compare a compatible model before and after tuning against Sol. Use unseen cases and blinded reviews. Switch only with demonstrated benefit, adequate accuracy and privacy, acceptable latency and cost. No minimum dataset size or replacement date has been set.

Read [ADR 0016](../adr/0016-report-feedback.md) and the [short feedback and training plan](report-feedback.md).

## Rules worth carrying forward

- Use local calendar dates across DST. Keep later observations out of matching. Reuse the same matches at 1, 3 and 7 days. Follow-ups must precede the selected reference date. See [matching](../adr/0005-personalized-morning-similarity.md) and [HRV baselines](../adr/0012-hrv-recovery-context.md).
- Preserve unknowns and explicit zeros. Missing workouts cannot establish rest. Daily classifies rated workouts only. Its total count in an intensity band may be unknown. Never infer a joint outcome from unrelated totals.
- Keep technical provenance in Data sources. Preserve weekday labels and reference date. Use existing design components and keep expensive HealthKit reads lazy and cancellable.
- Discuss work in Polish. Write UI, code, tests, documentation and commits in English. Preserve user notes and supplied artifacts verbatim unless edits are requested. Separate conversation from requirements. Check conclusions independently and explain trade-offs.
- Deliver one testable change at a time. State what changed, where to see it on iPhone, what was verified and whether a native rebuild is needed. Keep commits scoped and push only on request. Do not include secrets, private data, screenshots or unrelated edits.

## Verification

Run the following inside each affected package. Use Bun and install dependencies only if missing.

```sh
TZ=Europe/Warsaw bun test
bun run typecheck
```

For app integration changes, also run this inside `deja-vu-app`.

```sh
CI=1 EXPO_OFFLINE=1 bun run expo export --platform ios --output-dir dist
```

Run `git diff --check` at the root. Device behavior and visual quality still require an iPhone development build. See [setup](../../README.md), [current flow](../product/mvp-diagram.md) and [future flow](../product/target-diagram.md).
