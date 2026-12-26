# Individual memories

[All decisions](README.md) · **ADR 0010**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-16 | Filip Koniuszewski |

> **Decision** · Show up to five documented experiences separately from group statistics.

## Context

A single documented day can help an athlete remember an experience even when there are too few observations to summarize a pattern.

## Decision

[Something familiar](../../deja-vu-app/src/recall/memories.ts) uses the fixed ranking after matching. Require a saved morning entry recorded and last edited by local noon, a saved v2 workout rating or a workout note. A single entry is enough to recall a date. Keep the aggregate thresholds from [ADR 0009](0009-report-observations.md).

### Date selection

Prefer days with more of the following available items — a morning check-in, a rated session and a note on the morning or featured workout. Break ties by next-morning HRV or energy coverage, a featured sport not yet shown, similarity and recency. Select up to five dates.

### Featured workout

Prefer a rated session with a note, then a rated session, then a session with a note, then the earliest workout. Resolve ties by start time. Preserve all sessions in the full day. Outcome magnitude and note content never determine order.

## Consequences

### Easier

- A single experience can be recalled using existing local reads. Original notes stay on the device.

### Harder

- Documented experiences may overrepresent days the athlete chose to describe. Keep them separate from group statistics.
- Always compare the next local morning independently of the selected horizon. Exclude follow-ups on or after the reference date.
