# Verify two embedding shortlists with GPT-5.4 mini

> Historical experiment. Commands and model choices reflect Git revision `bcb6d31`. See [ADR 0021](../../adr/0021-morning-note-embeddings.md) for the selected pipeline.

## Protocol fixed before scoring

Reuse the [24 fictional queries and 40 candidate notes](../../../deja-vu-bff/src/trial/embeddings/verificationCases.ts) from the [local trial](semantic-verification.md). This is a paired diagnostic on known examples, not held-out validation. Keep the saved local Qwen3 4B instructed top five unchanged. Embed the same raw memories and queries with text-embedding-3-large (3072 dimensions, one batch). Use the same Qdrant cosine search and remove the temporary collection.

For each query give gpt-5.4-mini-2026-03-17 the same five-verdict prompt as the original local verifier for each shortlist separately. Preserve ranked order, omit scores, labels of expected answers and model identity. Use strict Structured Outputs, low effort, store disabled, 1024 output token limit. Select the first accepted memory or abstain. Run 48 checks, alternating arm order. No automatic retries. Record invalid results separately. Stop dispatch on unknown cost or transport failure.

Compare first place, target in five, correct selection, wrong selection, abstention, false returns on eight absent controls and precision of returned memories. Also compare queries where both lists include the target. Require fewer wrong selections than the nearest baseline, no loss of correct selections and zero false control returns to advance. Inspect any accepted contradictions. No personal data, outcomes, training, report generation or production integration.

## Results · 19 December 2026

[Recorded calls](semantic-mini-2026-12-19.jsonl) start with the embedding batch, then paired results in fixture order. Each list uses zero-based memory indices. The [shared prompt and selection code](../../../deja-vu-bff/src/trial/embeddings/verify.ts) use the original five-verdict instructions and candidate letters. OpenAI vectors used a 3072-dimensional temporary collection. The cluster had no remaining probes after cleanup.

| Embeddings                | First | First three | First five | Correct after mini | Wrong returns | Correctly declined controls | Precision of returns |
| ------------------------- | ----: | ----------: | ---------: | -----------------: | ------------: | --------------------------: | -------------------: |
| Instructed local Qwen3 4B |  3/16 |        9/16 |      12/16 |              12/16 |          0/24 |                         8/8 |                12/12 |
| OpenAI large              |  2/16 |       15/16 |      16/16 |              16/16 |          0/24 |                         8/8 |                16/16 |

Both passed the trial criteria. Mini marked exactly the intended memory on all 12 shared hits in each arm. On local lists it abstained on four additional queries where the target was absent. The local chat verifier previously selected 2/16 with the same five-verdict task and returned three false controls. Mini recovered the resolved dizziness note and declined the opposite elbow symptom. The fresh OpenAI embedding batch recovered two more paraphrases and two more negations than the local lists.

A post-hoc local embedding batch reproduced all 24 ordered shortlists by exact cosine. Missing targets ranked 6 (hill), 8 (sweat), 10 (ankle) and 23 (allergy). Ten candidates would include 15/16, but verification with ten was not tested. Widening the list would expose more notes to the verifier. Do not expand personal scope on this evidence.

All 49 paid requests succeeded with known usage, no retries, invalid responses or fallback. One OpenAI embedding batch took 1732 ms and cost an estimated $0.00010894 for 838 tokens. Mini took a median 1260 ms on local lists ($0.01920225 for 24 calls) and 1167 ms on OpenAI lists ($0.01882350 for 24 calls), in groups of four concurrent requests. Total estimated $0.03813469 recorded in BFF usage. Rates from [mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) and [embeddings](https://developers.openai.com/api/docs/models/text-embedding-3-large).

OpenAI large plus mini is the quality leader on this small, known pool. Local embedding keeps full-history embedding on the Mac but still sends the query and five candidates to mini. Both paths need separate privacy review and consent before personal use. Validate on unseen, more varied cases before choosing a production configuration.
