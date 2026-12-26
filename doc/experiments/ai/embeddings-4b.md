# Larger local embeddings on fresh Polish notes

> Historical experiment. Commands and model choices reflect Git revision `bcb6d31`. See [ADR 0021](../../adr/0021-morning-note-embeddings.md) for the selected pipeline.

## Protocol fixed before scoring

Repeat the [first comparison](embeddings.md) with [new fictional inputs](../../../deja-vu-bff/src/trial/embeddings/fresh.ts). Freeze 16 intended matches, their paired distractors and four queries without a relevant match before running any model. Each query searches all 32 candidates. Use the same raw strings and exact cosine scorer for all models. Retain the local preference rule of at most one fewer first-place hit than OpenAI and no extra paired distractor errors. Report top three separately. This tests candidate retrieval only. No threshold or permission to send personal text follows from the test.

Run one batch per model on the new set. Also test 4B with the previous query instruction on the fresh set and raw 4B on the original set as secondary checks. Exclude these from selection. From the BFF, use `bun src/trial/embeddings/local.ts --fresh` for 0.6B, add `--4b` for the larger model and `--instruct` for the secondary instruction check. Omit `--fresh` for the original pool. Use one paid request as in the original protocol, with no automatic retries.

## Results · 19 December 2026

[Individual scores](embeddings-4b-2026-12-19.json) follow the same order and conventions as the first trial. The first four arms use the fresh set. The last two use the original set. Each batch contains 52 strings. The four unmatched controls per set have no target and are excluded from hit counts.

| Fresh set                                   | First | First three | Paired distractor ahead or tied |   Batch |
| ------------------------------------------- | ----: | ----------: | ------------------------------: | ------: |
| Qwen3 0.6B                                  |  2/16 |        9/16 |                           14/16 | 2185 ms |
| Qwen3 4B                                    |  1/16 |       14/16 |                           15/16 | 6444 ms |
| OpenAI large                                |  5/16 |       16/16 |                           11/16 | 1570 ms |
| Qwen3 4B with query instruction (secondary) |  6/16 |       15/16 |                            9/16 | 5565 ms |

Raw 4B missed the preference rule. It found all eight paraphrase targets in the first three but ranked the paired distractor higher for seven. On the four negation queries it found three targets in the first three and none first. OpenAI found all four and ranked one first. Both raw models paired “Tej nocy nie było skurczy.” with “Tej nocy znowu były skurcze.” All models returned candidates even for “Hmm.”.

On the original set raw 4B scored 2/16 first and 9/16 in the first three (3428 ms). After seeing the new results we checked the same instruction on the original set as an additional exploratory run (5321 ms). It reached 5/16 and 12/16. Across the two pools separately searched, instructed 4B and OpenAI each placed 11/32 intended memories first, with 27/32 and 29/32 in the first three respectively. These small, deliberately difficult sets favor distractors with shared words. The comparison cannot establish equivalent performance.

Prefer testing local instructed 4B as a shortlist generator with independent checks for contradictions and absent matches on unseen cases. Keep the original note unchanged when indexing. Only the search query gets the instruction. Do not select a personal model or accept a memory solely on these results.

Ollama 0.40.21 ran on an M1 Pro. The [4B model](https://ollama.com/library/qwen3-embedding:4b) used digest prefix df5bd2e3c74c and 2560 dimensions. Each local model loaded for its first batch. Later 4B runs reused it. Elapsed times include transport and are single observations. Five local batches and one successful OpenAI call, no failures or retries. The BFF recorded 750 tokens at [$0.13 per million](https://developers.openai.com/api/docs/models/text-embedding-3-large), estimated $0.00009750. No personal inputs or Qdrant writes.
