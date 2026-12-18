# Use SQLite for records and Qdrant for semantic recall

[All decisions](README.md) · **ADR 0018**

| Status | Date | Author(s) |
| --- | --- | --- |
| Planned | 2026-12-18 | Filip Koniuszewski |

> **Decision** · Use separate SQLite databases on the Mac and iPhone for structured records and reserve Qdrant for semantic search.

## Context

The athlete needs to reopen an exact report by date. The backend needs to total costs and track paired devices. Finding two notes that describe a similar experience in different words requires a separate form of retrieval.

## Decision

- **BFF** · Use SQLite for pairing state and technical usage records. Keep pairing separate from usage retention. Delete technical logs after 90 days. Exclude report content, prompts, notes and health records. This choice does not authorize personal transfers under [ADR 0002](0002-mobile-bff.md).
- **iPhone** · Use SQLite for local report versions, [feedback](0016-report-feedback.md) and synchronization state. Track the source revision and pending updates or deletions independently of the vector index. Keep device credentials in Keychain.
- **Semantic search** · Index approved experiences in a dedicated Déjà Vu collection. Resolve matches against original records. Keep semantic matches separate from physiological comparisons.

Follow the [release sequence](../plan/roadmap.md#release-plan). HealthKit remains the source for measurements. Migrating [morning check-ins](0003-morning-check-in-storage.md) or [workout feedback](0013-workout-feedback.md) and caching historical measurements require separate decisions.

## Consequences

### Easier

- The athlete can reopen saved reports offline. Exact totals and pending work remain available independently of vector search.

### Harder

- Each database needs migrations and deletion tests. Index updates must tolerate retries and edits while the backend is offline.
