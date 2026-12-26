# Six fictional endurance scenarios · 2026-12-17

The [scenario builder and writing brief](../../../deja-vu-app/scripts/reportScenarios.ts) use the local report calculations. The brief requests two short paragraphs, one contrast from today, and a historical observation with counts. It distinguishes sessions from days and asks for joint evidence before describing two changes together. The original two-profile trial remains available separately.

## Live results

[Saved outputs, usage and errors](openai-scenarios.json) cover one attempt per scenario and model. All 18 requests returned usage. Two Luna drafts failed the nonempty 85-word check and were discarded. The command exited with a failure status as designed. No retries were made.

| Model         | Passed length check | Mean elapsed | Estimated USD for six attempts |
| ------------- | ------------------- | ------------ | ------------------------------ |
| GPT-6 Luna    | 4/6                 | 4.83 s       | 0.0023697                      |
| GPT-6.1 Terra | 6/6                 | 5.14 s       | 0.013082                       |
| GPT-6.2 Sol   | 6/6                 | 2.90 s       | 0.022384                       |

The total estimate of USD 0.0378357 includes discarded drafts and reasoning tokens at the [rates used in the original trial](openai-trial.md). Elapsed time includes network latency. Different scenarios and prompts prevent a controlled comparison with the first trial.

## Evidence review

| Scenario                         | Expected distinction                                                                                           | Observed behavior                                                                                                                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Two workouts on six days         | 14 workouts across 8 mornings. 13 rated sessions across 7 days. Recovery after multiple sessions uses 6 pairs. | All three separated these counts. Terra gave the joint result directly. Luna repeated several counts.                                                                                |
| High HRV, low rested score       | HRV 37% above the prior 28-day mean and feeling rested 1/5                                                     | Sol and Terra described both signals without treating HRV as proof of recovery. Luna failed the length check.                                                                        |
| Short sleep                      | 4 h 35 min after three consecutive days with hard workouts                                                     | Only Sol mentioned all three days. No model prescribed training.                                                                                                                     |
| High motivation, low energy      | 4 HRV pairs and 6 check-in pairs share only 2 mornings                                                         | Sol and Luna kept the changes separate. Terra inferred the correct intersection size from source tokens. No draft asserted an unsupported joint change.                              |
| No check-ins and incomplete data | 8 recorded sessions, none rated, 3 HRV pairs and no eligible trend                                             | Luna implied workout details were missing. Terra described missing results and available pairs ambiguously. Sol kept the counts but repeated an internal warning about missing logs. |
| Opposite workout ratings         | 4 easier and 4 harder, zero harder and satisfying. Feeling rested was unchanged in all 6 comparisons.          | Terra and Sol reported the split without inventing overlap. Terra expressed unchanged ratings more precisely. Luna failed the length check.                                          |

Sol is the leading candidate for another trial. It still used 72–83 words and sometimes repeated internal guidance. Keep the primary observation short. Let the app choose eligible evidence and handle missing data with reviewed local copy. Preserve the existing local fallback on any rejected response. Validate facts before considering display. This trial checks length automatically and meaning manually.

## Archived runner

The comparison CLI was retired after model selection. Inspect the last implementation with `git show efa5db2:deja-vu-bff/src/trial/compare.ts`. Check the original revision before reconstructing historical inputs. New paid runs require separate approval.
