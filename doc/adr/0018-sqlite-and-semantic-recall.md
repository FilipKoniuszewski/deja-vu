# Use SQLite for records and Qdrant for semantic recall

[All decisions](README.md) · **ADR 0018**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-18 | Filip Koniuszewski |

> **Decision** · Use separate SQLite databases on the Mac and iPhone for structured records and reserve Qdrant for semantic search.

## Context

The athlete needs to reopen an exact report by date. The backend needs to total costs and track paired devices. Finding two notes that describe a similar experience in different words requires a separate form of retrieval.

## Decision

- **BFF** · Use SQLite for pairing state and technical usage records. Keep pairing separate from usage retention. Delete technical logs after 90 days. Exclude report content, prompts, notes and health records. This choice does not authorize personal transfers under [ADR 0002](0002-mobile-bff.md).
- **iPhone** · Use SQLite for local report versions, [feedback](0016-report-feedback.md) and synchronization state. Track the source revision and pending updates or deletions independently of the vector index. Keep device credentials in Keychain.
- **Semantic search** · Index [approved morning notes](0021-morning-note-embeddings.md) in a dedicated Déjà Vu collection. Resolve matches against original records. Keep semantic matches separate from physiological comparisons.

Follow the [release sequence](../plan/roadmap.md#release-plan). HealthKit remains the source for measurements. Migrating [morning check-ins](0003-morning-check-in-storage.md) or [workout feedback](0013-workout-feedback.md) and caching historical measurements require separate decisions.

### Report history

Use [SQLCipher on iPhone](../../deja-vu-app/src/history/device.ts) with a random key in device-only Keychain, available when unlocked. Require cipher support before creating tables. A key lost during device migration leaves the database unreadable. Keep [report versions and their choices](../../deja-vu-app/src/history/store.ts) together. Local history remains accessible with AI disabled. History failures leave the verified narrative readable and never trigger another provider call. An app-level deletion cannot erase provider logs or existing backups.

Schema 3 adds nullable `sourceDays` to each report version. The phone keeps supporting dates grouped by metric and horizon. Repeated training dates preserve distinct sessions. Restore the newest saved version for the local day. Older reports without a date index remain readable. A link opens the current record for that date, which can change after the report was saved.

Keep local comparison outcomes in the optional per-version audit alongside source dates. Distinguish completion, timeout and failure. Leave missing outcomes unknown for older reports. Compute [coverage](../guide.md#local-report-history) on device from the newest AI report per day. Count an additional Recovery source date only when both sections have dated evidence. Keep these diagnostics separate from the athlete’s usefulness vote.

### Identity and revisions

Use the random request UUID of a successful report as its immutable local version ID. Replaying a response cannot create a second version. Regeneration gets a new ID even when the words match. Group versions by the original local reference day. Link each vote and evidence snapshot to exactly one version. Delete linked records with their version.

Schema 2 adds an independent [morning sync table](../../deja-vu-app/src/sync/store.ts) to the same encrypted database. Opening history creates no source rows. Clearing reports leaves sync state intact. Only reconcile approved days after [shared AI consent](0021-morning-note-embeddings.md). Assign each eligible source an opaque UUID on the phone. Store its local day, original and latest save timestamps, revision and last acknowledged revision. Keep note text and scores in Keychain. Persist a monotonically increasing revision for each change. The [in-memory counters](../../deja-vu-app/src/checkin/store.ts) reset on launch and cannot serve this purpose.

Re-read the original in order before reconciling. A failed read leaves the mapping intact. A changed first save time indicates a replacement. Retire the old ID and insert the new mapping atomically. Repeated reads of the same timestamp pair do nothing. This relies on saves updating the edit timestamp. Changes with identical timestamps cannot be distinguished. A ratings-only edit can cause a redundant refresh.

Retry an upsert with the same source ID and revision. Serialize writes per source and acknowledge only the revision sent. A newer edit stays pending. On deletion, stop returning the source locally and retain only the ID and deletion revision until removal is acknowledged. A recreated source receives a fresh ID. Reconcile with the original records after interrupted writes before syncing.

## Consequences

### Easier

- The athlete can reopen saved reports offline. Exact totals and pending work remain available independently of vector search.

### Harder

- Each database needs migrations and deletion tests. Index updates must tolerate retries and edits while the backend is offline.
