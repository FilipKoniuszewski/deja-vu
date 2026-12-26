# Verify individual report sentences

[All decisions](README.md) · **ADR 0020**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-18 | Filip Koniuszewski |

> **Decision** · Verify sections independently. Render the selected Training statistic in code.

## Update · 25 December 2026

The current independent section schema supersedes the original wording rules below. The writer may select one Training fact by ID or omit it. Reject extra text, unknown IDs, cross-section choices and the dependent overlap fact. The BFF renders the exact count, population and estimation caveat from approved evidence before verification. Other sections can attribute an explicitly described workout to the athlete. A plan or an average cannot establish which workout was completed. Open prose still requires model verification.

A valid limited result can retain context with a local search summary. After validating the response, the phone can add recorded comparisons, rating splits and follow-ups locally. See the [current flow](../product/mvp-diagram.md#current-daily-reports) and [schema regression tests](../../deja-vu-bff/src/private/__tests__/trainingGrounding.test.ts). Stable runs on [Railway](0022-railway-production-backend.md).

## Context

The [cited writer](0015-report-writing.md) rejected entire reports for individual phrases. A sentence may also combine facts across several observations. The owner wants flexible wording, correct comparisons and a useful partial result.

## Original decision

Use [strict JSON schemas](https://developers.openai.com/api/docs/guides/structured-outputs/) for both stages. Sol writes one context sentence and up to two sentences each for training, next-morning recovery and one familiar experience. Optional day3 and day7 arrays each allow one sentence when that window has evidence. Target 45–60 words and cap each sentence at 500 characters. The verifier sees only the selected familiar candidate. Daily displays match counts separately.

The BFF assigns positional IDs. [GPT-5.4 mini](../experiments/ai/verification.md) checks each sentence against the same approved evidence and returns one verdict and fixed reason per ID. Require exact coverage and consistent verdicts. Treat both notes and draft as untrusted. Do not let the verifier rewrite the report.

Check explicit numbers, common units and count pairs against the relevant section in code. The verifier judges meaning, attribution, population, timing and direction. Keep only supported sentences that pass local checks. Drop dependent fragments after a removal. For short 3- and 7-day comparisons, also check the named metric, direction and exact pair count. Require context and at least one supported historical sentence across the remaining sections. Use the local summary for malformed, refused, incomplete, unverified or stale results.

Follow [ADR 0019](0019-private-ai-reports.md) for pairing, transport, consent, deletion and retention. Both requests go to OpenAI with storage disabled. The second includes the draft and the same permitted evidence. Require fresh live permission for this workflow. Count one report attempt, account for each provider request separately, and recheck access and budget before verification. Keep only fixed diagnostic codes and technical usage on the Mac.

## Consequences

### Easier

- A bad sentence can be removed while preserving independent observations.
- A future local report verifier can implement the same sentence contract independently of [semantic retrieval](0021-morning-note-embeddings.md).

### Harder

- Two calls add latency and cost. A verifier can still miss a false claim or reject a true one.
- The [usefulness vote](0016-report-feedback.md) remains separate from factual review.
