# Verify individual report sentences

[All decisions](README.md) · **ADR 0020**

| Status | Date | Author(s) |
| --- | --- | --- |
| Provisional | 2026-12-18 | Filip Koniuszewski |

> **Decision** · Let Sol write independent sentences and use a separate verifier to retain supported observations.

## Context

The [cited writer](0015-report-writing.md) rejected entire reports for individual phrases. A sentence may also combine facts across several observations. The owner wants flexible wording, correct comparisons and a useful partial result.

## Decision

Use [strict JSON schemas](https://developers.openai.com/api/docs/guides/structured-outputs/) for both stages. Sol writes English sentences in today and history arrays. Target 45–60 words. Use a safety bound of eight sentences in total with a maximum of 500 characters each. Daily displays match counts separately.

The BFF assigns positional IDs. [GPT-5.4 mini](../experiments/ai/verification.md) checks each sentence against the same approved evidence and returns one verdict and fixed reason per ID. Require exact coverage and consistent verdicts. Treat both notes and draft as untrusted. Do not let the verifier rewrite the report.

Check explicit numbers, common units and count pairs against the relevant section in code. The verifier judges meaning, attribution, population, timing and direction. Keep only supported sentences that pass local checks. Drop dependent fragments after a removal. Require at least one usable sentence per section. Use the local summary for malformed, refused, incomplete, unverified or stale results.

Follow [ADR 0019](0019-private-ai-reports.md) for pairing, transport, consent, deletion and retention. Both requests go to OpenAI with storage disabled. The second includes the draft and the same permitted evidence. Require fresh live permission for this workflow. Count one report attempt, account for each provider request separately, and recheck access and budget before verification. Keep only fixed diagnostic codes and technical usage on the Mac.

## Consequences

### Easier

- A bad sentence can be removed while preserving independent observations.
- A future local report verifier can implement the same sentence contract independently of [semantic retrieval](0021-morning-note-embeddings.md).

### Harder

- Two calls add latency and cost. A verifier can still miss a false claim or reject a true one.
- The [usefulness vote](0016-report-feedback.md) remains separate from factual review.
