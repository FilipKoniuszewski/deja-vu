# Polish morning note retrieval

> Historical experiment. Commands and model choices reflect Git revision `bcb6d31`. See [ADR 0021](../../adr/0021-morning-note-embeddings.md) for the selected pipeline.

## Protocol fixed before scoring

Search the [fictional pool](../../../deja-vu-bff/src/trial/embeddings/cases.ts) of 32 notes for each of 20 queries. Each of the first 16 has one intended memory and a paired distractor. Four controls have no intended answer. The motivation and sleep examples draw on [earlier fictional notes](../../../deja-vu-app/scripts/reportNotes.ts). No personal data, dates, physiological context, generated reports or outcomes enter this comparison.

Use the same raw Polish strings, candidate order and one batch per model, default dimensions, no query instruction. Compute exact cosine locally, penalizing ties. Compare first place, presence in the first three and distractors matching or beating the intended note. Prefer local if within one first-place hit of OpenAI or better and with no extra paired distractor errors. Inspect negations separately. Neither model can establish a factual match from similarity alone. Inspect unmatched scores without fitting a threshold. Measure elapsed batch time including transport. One batch cannot establish steady-state latency.

Run the local arm with `bun src/trial/embeddings/local.ts` in the BFF with Ollama listening on loopback and `qwen3-embedding:0.6b` installed. Override the port with `OLLAMA_PORT`. For the paid arm send the pool then the queries to OpenAI /v1/embeddings with text-embedding-3-large, order by response index and use the same [scorer](../../../deja-vu-bff/src/trial/embeddings/score.ts). One request only, no automatic retries.

## Results · 19 December 2026

[Individual results](embeddings-2026-12-19.json) follow query order. Index is zero-based in the pool, cosine describes the nearest candidate, rank describes the intended memory, and negativeAhead includes ties. The last four rows per arm are controls.

| Model                                     | First | First three | Paired distractor ahead |   Batch |
| ----------------------------------------- | ----: | ----------: | ----------------------: | ------: |
| Qwen3 0.6B, 1024 dimensions               |  1/16 |        6/16 |                   14/16 | 2403 ms |
| OpenAI large, 3072 dimensions             |  6/16 |       13/16 |                    9/16 | 2580 ms |
| Qwen3 with query instruction, exploratory |  2/16 |        7/16 |                   12/16 | 1171 ms |

| First three by group   | Paraphrase | Negation | Short |
| ---------------------- | ---------: | -------: | ----: |
| Qwen3                  |        4/8 |      2/4 |   0/4 |
| OpenAI                 |        6/8 |      4/4 |   3/4 |
| Qwen3 with instruction |        4/8 |      2/4 |   1/4 |

Ollama 0.40.21 ran locally on an M1 Pro with model digest prefix ac6da0dfba84. A second batch in reverse order reproduced all 16 target ranks. A third, warm batch used [Qwen's instruction format](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B) only for queries (run with `--instruct`). This post-hoc check is exploratory. One successful OpenAI call used 584 tokens at [$0.13 per million](https://developers.openai.com/api/docs/models/text-embedding-3-large), estimated $0.00007592, recorded in BFF usage. No transport failures or retries. No Qdrant writes.

Both raw models ranked late programming first for the project query. Both put “Jestem zmęczony.” first for “Nie jestem zmęczony.” OpenAI found all four negation targets within three, but ranked only one first. Even “Tak sobie.” returned a nearest OpenAI score of 0.528, above the valid hunger hit at 0.4872. A nearest neighbor alone cannot justify surfacing a memory.

The small local model missed the preference criterion. OpenAI is the stronger candidate generator in this deliberately difficult pool. Short expressions can be ambiguous and the labels reflect one judgment. Before selecting a model, compare a stronger local alternative on fresh cases and check rejection of contradictory or unrelated matches. Keep external processing of personal notes disabled. No ranking or acceptance threshold is approved.
