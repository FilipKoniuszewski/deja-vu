# Sentence verification · 23 December 2026

We closed the local sentence verification trials. GPT-5.4 mini remains the production verifier. TypeScript computes the statistics, Sol writes the report and mini checks each sentence against the evidence. This decision applies only to report sentences. The [note retrieval experiments](semantic-mini.md) evaluated a different task.

## What we learned from Qwen

We used MLX to train 4-bit QLoRA adapters for Qwen3-4B-Instruct-2507 on 23,600 generated examples. Validation selected eight layers and rank eight. The v4 model scored 1,156/1,280 on the generated test and 709/720 on a separate challenge focused on counts, direction, time windows and groups. Neither score described performance across complete report contexts.

On validation, requiring the Yes logit to exceed the No logit by more than 1.0 reduced false acceptances from 35 to 25 and increased false rejections from 45 to 52. After 38 further training steps on 112 new examples and 192 replayed examples, calibrated v5 accepted 35 unsupported claims and rejected 51 supported claims. We selected calibrated v4 before examining the report diagnostic.

| Six fictional reports | Unsupported accepted / 18 | Supported rejected / 18 | Correct / 36 |
| --------------------- | ------------------------: | ----------------------: | -----------: |
| v4 original           |                         5 |                       8 |           23 |
| v4 calibrated         |                         3 |                       8 |           25 |
| v5 calibrated         |                         4 |                       7 |           25 |

Calibrated v4 treated a swimmer's speculation about lost sleep as an established cause. It also rejected correct comparisons and unit conversions. The sample is small and contains no personal records. It does not establish a ceiling for local models.

The last revision with the trainer is `c89f8d6`. The Mac archive at `~/Library/Application Support/DejaVuTrials/Qwen-archive-c89f8d6/` contains recovery instructions in `RESTORE.md`, the BFF snapshot, generated data, environment, weights, checkpoints, logs and evaluation results. Keep these artifacts outside Git.

## Gemma 3 12B and GPT-5.4 mini

The first comparison sent the same instructions and six fictional contexts to both models. Each request contained six shuffled claims without labels. Both returned one boolean per claim. These are the same 36 claims used above, but Qwen evaluated one sentence per call. The comparison tests a simplified prompt, separate from the [production verifier protocol](verification.md).

| Model                     | Unsupported accepted / 18 | Supported rejected / 18 | Correct / 36 | Total seconds |
| ------------------------- | ------------------------: | ----------------------: | -----------: | ------------: |
| Gemma 3 12B, untuned      |                         2 |                       3 |           31 |         29.48 |
| GPT-5.4 mini (2026-03-17) |                         0 |                       1 |           35 |         14.26 |

Both rejected the supported statement that three of four rated strength sessions felt harder than expected. Gemma also accepted a causal link between extra training time and a drop in energy, and counted three rides on two days as three active cycling days. It rejected a correct weekly total and a conversion of sleep duration to minutes.

Gemma ran on an M1 Pro with 16 GB of memory via Ollama (`gemma3:12b`, digest prefix `b92b218582c5`). Its first request took 11.83 seconds including loading. The other five averaged 3.53 seconds. Mini used low reasoning and disabled response storage. Six calls cost an estimated USD 0.00664. Only fictional prompts went to OpenAI.

## Final comparison on 200 new fictional claims

Each model received the same 20 contexts, each with ten shuffled claims and no labels. The test covered workouts across multiple days, missing readings, paired outcomes, notes and unsupported explanations. We scored the original responses and then replayed them with numeric rules overriding decisions for 45 claims that matched specific sentence patterns.

| Approach                        | Unsupported accepted / 100 | Supported rejected / 100 | Correct / 200 |
| ------------------------------- | -------------------------: | -----------------------: | ------------: |
| Gemma 3 12B                     |                         13 |                       39 |           148 |
| Gemma with numeric rules        |                          9 |                       23 |           168 |
| GPT-5.4 mini                    |                          2 |                        0 |           198 |
| GPT-5.4 mini with numeric rules |                          1 |                        0 |           199 |

Mini accepted a wrong workout count and confused the latest sleep duration with the usual duration. The rules corrected the count. One correction on a fixed set of sentence patterns did not justify maintaining a parser for free-form prose. We dropped the rules and retained the underlying calculations. The 20 mini requests cost an estimated USD 0.0314.

The Gemma run with examples stopped after six contexts. We did not run the smaller batches. Neither variant contributed to the table. These fictional cases do not estimate accuracy on personal reports.

Revision `7e1dbaa` preserves the MiniLM trial, Gemma comparisons, scoring code and fixtures. The Mac keeps a BFF snapshot under `~/Library/Application Support/DejaVuTrials/sentence-verifiers-7e1dbaa/` and raw results in the adjacent `report-comparison-20261223/` and `report-pilot-200/` directories.
