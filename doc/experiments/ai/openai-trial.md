# OpenAI writing trial · 2026-12-17

The [six original responses and measurements](openai-trial.json) use only the [two fictional prompts](report-writing.md#second-trial--today-in-context). Each model received each prompt once, sequentially, with low reasoning effort and a 1,024-token output cap. The new profile used 399 input tokens and the established profile used 1,609. No input tokens were cached. All responses fit the 85-word limit.

| Model         | New / established output tokens | Mean elapsed | Estimated USD for both | USD for 30 reports at this mix |
| ------------- | ------------------------------- | ------------ | ---------------------- | ------------------------------ |
| GPT-6 Luna    | 357 / 291                       | 4.36 s       | 0.0005248              | 0.007872                       |
| GPT-6.1 Terra | 240 / 190                       | 4.99 s       | 0.004158               | 0.06237                        |
| GPT-6.2 Sol   | 115 / 98                        | 2.87 s       | 0.006146               | 0.09219                        |

Total estimated token cost was USD 0.0108288 using [standard rates](https://developers.openai.com/api/docs/pricing/) on the trial date. Output includes reasoning tokens. Elapsed time includes the network. The projection assumes 15 reports per profile with no retries. Neither latency nor reliability can be established from two calls.

## Editorial review

- Luna put three historical sessions under Today, where the recent week only had two. Its established report preserved the four satisfying sessions among five harder ones, but the wording obscured how many workouts were recorded per day.
- Terra separated the two time windows in the new profile. Its established report repeated most of the dashboard and counted rated days instead of sessions. Both are seven in this fixture. They can diverge on a double-session day.
- Sol kept the small-sample warning in the new profile. In the established profile it selected the joint observation. Among six shared pairs, HRV rose four times. Three of those four also had worse rested ratings. This agrees with the joint table. The wording still leaves room to clarify that each comparison follows a day with one recorded workout.

Use Sol as the writing reference for the next trial. Recheck Luna with separate time windows and explicit units before selecting a production model. Include double sessions and cases where dates with HRV and check-ins differ. The length check alone cannot establish factual accuracy.

## Archived runner

The comparison CLI was retired after model selection. Inspect the last implementation with `git show efa5db2:deja-vu-bff/src/trial/compare.ts`. Check the original revision before reconstructing historical inputs. New paid runs require separate approval.
