# Index morning notes with separate consent

[All decisions](README.md) · **ADR 0021**

| Status | Date | Author(s) |
| --- | --- | --- |
| Planned | 2026-12-19 | Filip Koniuszewski |

> **Decision** · Use OpenAI embeddings, Qdrant Cloud and GPT-5.4 mini to retrieve and verify approved morning notes.

## Context

Different words can describe a similar experience. The athlete wants to recall the day around a note without letting later outcomes influence selection. A dedicated cloud cluster reduces maintenance, but even a vector can reveal sensitive information.

## Decision

### Sources and timing

Index one nonempty original-language note per saved morning check-in across all available history. Require creation and last edit by local noon on the check-in date. Replace eligible edits and remove deleted or ineligible entries. Keep no earlier note versions. Exclude ratings, measurements, workout feedback and generated reports from embeddings.

For retrieval, require earlier dates and apply the [reference morning ratings cutoff](0005-personalized-morning-similarity.md#decision) before selection. Keep physiological ranking and counts separate. Resolve the [opaque source ID and revision](0018-sqlite-and-semantic-recall.md#identity-and-revisions) through iPhone SQLite. Use the local day to read SecureStore and HealthKit. Only after selection attach training, feedback and next-morning observations available within the reference date.

### Retrieval

Use OpenAI `text-embedding-3-large` for notes and queries. Search [3072-dimensional vectors with cosine similarity](../../deja-vu-bff/src/qdrant/morningIndex.ts). On [known fictional cases](../experiments/ai/semantic-mini.md), the first five contained 16/16 targets versus 12/16 with local embeddings. Validate on unseen cases before personal use.

Check eligibility and revisions on the phone. Send the reference note and up to five eligible original notes to GPT-5.4 mini under temporary labels. Take the highest-ranked confirmed match. Abstain on uncertainty, invalid output or missing permission. Keep the existing report path available. [Sentence verification](0020-structured-report-verification.md) remains separate.

### Consent and transport

Default Semantic memory to off. Require explicit opt-in covering OpenAI processing of the full eligible history, ongoing changes, queries, candidate verification and Qdrant storage. [Report permissions](0019-private-ai-reports.md#consent-and-scope) cannot grant this access. Require report and note permissions too before enriching a report. A model decision authorizes no personal transfers.

Use the revocable paired device token over trusted HTTPS to the Mac. Restrict access to the paired owner. Keep text transient and service keys server-side. Require HTTPS without redirects to providers. Send only note text as embedding input. Send Qdrant only vectors, opaque IDs and minimal synchronization metadata. Keep dates and record mappings local. Exclude content, vectors, credentials and source IDs from logs. Apply [technical retention](0018-sqlite-and-semantic-recall.md#decision) and account for each provider call against the BFF budget.

### Historical import on iPhone

Count locally before offering consent. SecureStore keys are per local day. The first check-in build (`88aa717`, 13 December 2026) only accepted the current day. Scan back through 12 December to cover time zones, with no rolling cutoff. Revisit this bound if older entries become importable. Count only eligible nonempty notes. Recheck originals before sending.

Keep versioned permission and a random namespace in device secure storage for one paired HTTPS origin. Independent app and server flags default to off. v6.2.5 requires manual runs. Stopping a run preserves consent. Forgetting the Mac or losing authorization switches existing consent to removal only. Pair with the same origin again if necessary and retry cleanup before granting fresh consent. Losing the local mapping or namespace can prevent targeted deletion.

### Import batches

The [private endpoint](../../deja-vu-bff/src/private/memory.ts) accepts up to 16 notes per authenticated request with explicit versioned consent. A random installation secret and source UUID derive each opaque point ID. Only the revision accompanies its vector. Run one listener and serialize writes. Check stored revisions before embedding. A repeat after a lost acknowledgement skips completed writes. Failure between embedding and storage can incur another charge. Reserve the shared monthly budget separately from daily report attempts. Unknown usage stays reserved. Deletion needs no note or paid call.

### Withdrawal

Retain vectors while consent and eligible originals remain. On withdrawal stop searches and uploads immediately. Queue removal until acknowledged, including after offline periods. Preserve originals. Rebuild on renewed consent after cleanup or after index loss.

Use `store: false` for verification. [OpenAI](https://developers.openai.com/api/docs/guides/your-data/) lists no application state for embeddings and default abuse monitoring up to 30 days for both endpoints, subject to exceptions. Withdrawal cannot recall submitted content. Verify provider logging and deletion limits including backups before personal use.

## Consequences

### Easier

- A lost cluster can be replaced without collecting new check-ins.

### Harder

- Model changes require re-embedding. Offline deletion needs reconciliation.
- Historical HealthKit corrections can change the context shown later.
