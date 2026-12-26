# Verify retrieved morning memories locally

> Historical experiment. Commands and model choices reflect Git revision `bcb6d31`. See [ADR 0021](../../adr/0021-morning-note-embeddings.md) for the selected pipeline.

## Protocol fixed before running

Use [24 new fictional queries and 40 candidate notes](../../../deja-vu-bff/src/trial/embeddings/verificationCases.ts). Six paraphrases, six negations and four short queries each have one intended memory. Eight controls have none, including four with a close opposite. All historical notes are eligible by construction. This experiment excludes date filtering, health context, outcomes, synchronization and report writing.

Use [the previous instruction](embeddings-4b.md) only on queries. Compute Qwen3 4B embeddings locally and retrieve five cosine neighbors per query in a disposable Qdrant Cloud collection. Send only random UUIDs and fictional vectors. Delete the collection before verification. Compare the nearest result with the first candidate marked match by a separate local Qwen3 4B chat model. Give the verifier the five texts in rank order, without scores, targets or IDs. Permit no match. Count invalid responses separately and return no memory on failure.

Measure intended memories retrieved, selected correctly, wrongly selected and missed. Track false returns on controls, paired distractor selections, precision among returned memories and per-query latency. Require fewer wrong selections, no loss of correct selections and no false control returns to advance this configuration. Any accepted contradiction or invalid verdict needs review before personal use. Never tune on these outcomes and present the same cases as independent validation.

Run `bun src/trial/embeddings/verify.ts` in the BFF with [cloud probe access](../../guide.md#check-qdrant-cloud-on-the-mac) and both Ollama models available on loopback. Set `OLLAMA_PORT` if needed. The [historical runner](https://github.com/FilipKoniuszewski/deja-vu/blob/bcb6d31/deja-vu-bff/src/trial/embeddings/verify.ts) prints batch timings and one JSON line per query. Indices start at zero in the fictional memory pool.

## Results · 19 December 2026

[Primary results](semantic-verification-2026-12-19.jsonl) include all five verdicts. After observing errors, we ran an [exploratory replay](semantic-single-2026-12-19.jsonl) with the same model and ordered texts. The Polish prompt chose one letter or none. Both language and task changed, so the improvement cannot be attributed to language alone. Reproduce from the BFF with `bun src/trial/embeddings/verify.ts --replay < ../doc/experiments/ai/semantic-verification-2026-12-19.jsonl`. Replay uses the saved indices only and never contacts Qdrant.

| Selection                   | Correct when present | Wrong when present | Abstained when present | False returns when absent | Precision of returns |
| --------------------------- | -------------------: | -----------------: | ---------------------: | ------------------------: | -------------------: |
| Nearest                     |                 3/16 |              13/16 |                   0/16 |                       8/8 |                 3/24 |
| Five verdicts               |                 2/16 |              11/16 |                   3/16 |                       3/8 |                 2/16 |
| Single choice (exploratory) |                 8/16 |               7/16 |                   1/16 |                       7/8 |                 8/22 |

Only 12/16 intended memories reached the shortlist. Allergy, hill, ankle and sweat were missing. Re-embedding and computing exact cosine locally reproduced all 24 ordered shortlists. Both verifiers selected a resolved elbow symptom for a current complaint despite no eligible match. The five-verdict model replaced the correct dizziness match with the opposite. Single choice recovered the intended rain example but paired a query about waiting for the postman with an unrelated note about a dog sleeping through the night and a phone waking the writer. Across six negations nearest, five verdicts and single choice selected 1, 0 and 3 correct memories respectively.

Ollama 0.40.21 on M1 Pro used qwen3-embedding:4b (df5bd2e3c74c) and qwen3:4b (359d7dd4bcda). Temperature 0, seed 42, thinking disabled, structured output, 128 generated token limit. Two local embedding batches including the cross-check, 48 valid local chat responses, no inference failures, no paid calls. An early replay attempt rejected incomplete input before inference. Initial embedding batch took 9590 ms. Cloud creation, upload, query and deletion took 786 ms combined. First chat took 5093 ms. Median of the following 23 was 1463 ms. Warm replay took 961 ms first and 512 ms median thereafter. No probes remained.

Neither variant met the advancement rule. Do not feed these selections to reports. Next isolate verifier quality by testing explicit matched, contradictory and unrelated pairs on fresh examples with a stronger reference verifier before changing production architecture. Test retrieval misses separately. These small adversarial pools do not measure personal performance.
