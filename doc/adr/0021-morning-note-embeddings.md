# Index morning notes with separate consent

[All decisions](README.md) · **ADR 0021**

| Status | Date | Author(s) |
| --- | --- | --- |
| Planned | 2026-12-19 | Filip Koniuszewski |

> **Decision** · Prefer local embeddings on the Mac and keep a rebuildable index of approved morning notes in Qdrant Cloud.

## Context

Different words can describe a similar experience. The athlete wants to recall the day around a note without letting later outcomes influence selection. A dedicated cloud cluster reduces maintenance, but even a vector can reveal sensitive information.

## Decision

### Sources and timing

Index one nonempty original-language note per saved morning check-in across all available history. Require creation and last edit by local noon on the check-in date. Replace eligible edits and remove deleted or ineligible entries. Keep no earlier note versions. Exclude ratings, measurements, workout feedback and generated reports from embeddings.

For retrieval, require earlier dates and apply the [reference morning ratings cutoff](0005-personalized-morning-similarity.md#decision) before selection. Keep physiological ranking and counts separate. Resolve the [opaque source ID and revision](0018-sqlite-and-semantic-recall.md#identity-and-revisions) through iPhone SQLite. Use the local day to read SecureStore and HealthKit. Only after selection attach training, feedback and next-morning observations available within the reference date.

### Processing and consent

Default Semantic memory to off, independent of [report and note permissions](0019-private-ai-reports.md#consent-and-scope). Explain historical import, continuing sync, cloud storage and deletion before opt-in. Use the paired device token over trusted HTTPS to the Mac. Prefer Ollama running `qwen3-embedding:0.6b` on loopback. Compare Polish retrieval on fictional inputs before choosing the model. External embedding of personal text requires separate explicit consent. Never fall back to it automatically.

Keep text transient on the Mac. Use HTTPS and a server-only database key for a dedicated Déjà Vu collection in Qdrant Cloud. Send only vectors, opaque IDs and minimal synchronization metadata. Keep dates and original records on the phone. Restrict access to the paired owner. Exclude content, vectors, credentials and source IDs from logs. Apply [technical retention](0018-sqlite-and-semantic-recall.md#decision). Verify provider logging and deletion limits before personal use.

### Withdrawal

Retain vectors while consent and eligible originals remain. On withdrawal stop searches and uploads immediately. Queue removal of all vectors until acknowledged, including after offline periods. Preserve originals. Rebuild from eligible sources on renewed consent after cleanup or after index loss. Remote removal cannot guarantee immediate erasure of provider backups.

## Consequences

### Easier

- A lost cluster can be replaced without collecting new check-ins.

### Harder

- Model changes require re-embedding. Offline deletion needs reconciliation.
- Historical HealthKit corrections can change the context shown later.
