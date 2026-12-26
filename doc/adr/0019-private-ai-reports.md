# Keep personal AI reports optional on Daily

[All decisions](README.md) · **ADR 0019**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-18 | Filip Koniuszewski |

> **Decision** · Replace only the Daily narrative with a validated AI report and keep the local summary available on demand.

## Context

The athlete wants a concise interpretation of personal experience without losing access to the underlying observations. The [HTTP demo](0002-mobile-bff.md) serves fictional data. This decision does not authorize agent-initiated personal transfers or paid trials.

## Decision

### Display

Show the [local summary](0011-daily-report.md) once the athlete saves or skips today’s check-in. While the first report of the day is written, show the check-in instead and keep the local summary one tap away. Return to the local summary when generation fails, or as a safety limit after 45 seconds of comparing or 30 seconds of writing. Every check-in starts a new wait. An update keeps the previous report visible. Check the response against the current snapshot, permissions, counts, units, time windows and shared evidence. Only a valid, current response replaces the narrative. Keep the match and workout counts, HRV controls and Explore in place. Offer the local narrative through a disclosure without repeating the shared controls.

Keep local content when offline, blocked by limits or missing [eligible evidence](0015-report-writing.md#fallback). Discard invalid or stale responses. After a check-in edit, offer manual regeneration. Follow the [generation and retry rules](../plan/roadmap.md#v60--private-reports).

The [mobile session](../../deja-vu-app/src/recall/reportSession.ts) reuses the latest verified narrative in memory only for the same local day, evidence, selection and permissions. Discard in-flight work on navigation, backgrounding, edits or permission changes. Keep only the day, random request ID and retry status in a device-only Keychain entry for the current attempt. Reuse an unreachable attempt’s ID. After a completed attempt and with current sharing permission, show the latest surviving version for the same local day from encrypted history if the snapshot is no longer cached. Label it with its save time. It may predate edits. Only an explicit update generates a replacement. Never substitute another day or resend on history failure.

### Consent and scope

One [device-only choice](../../deja-vu-app/src/pairing/privacy.ts) per paired HTTPS origin covers summaries, notes, [report verification](0020-structured-report-verification.md) and [note indexing](0021-morning-note-embeddings.md). Start off. Never upgrade preview, prior report or indexing choices. Keep explicit verification in the request. Forgetting, revocation and pairing again clear access. Failed reads grant nothing. Withdrawal stops future sharing and queues vector removal. Local history remains independent.

Extend the [local context](0014-report-context.md) with approved notes from today’s check-in, matched mornings, their workouts and exact next mornings before the reference date. Exclude unrelated weekly notes, raw HealthKit records, workout identifiers and date lookups. Keep each note tied to its source.

The same choice also covers up to five earlier mornings that Explore selects as **Something familiar**, which the owner approved on 19 December 2026. Each one carries:

- sleep and HRV
- eligible check-in ratings and the note
- one featured workout with its activity, rating and note, including a workout without a note
- available next-morning changes in energy and HRV

The approved v7.4 extension adds only aggregate HRV and rating counts for exact 3- and 7-day comparisons under the same sharing choice. Keep the paired dates, later notes and individual later readings on the phone.

Send these mornings under labels such as `m3`, without dates or identifiers. Drop a local morning that [semantic recall](0021-morning-note-embeddings.md) already returned for the same day. Sol picks one source for **Something familiar**, and the verifier sees that day alone. The phone maps the returned label to the local date and saves it with the report text. Reject a label that does not match an eligible day.

### Transport and storage

Pair the iPhone with the Mac BFF over HTTPS using a single-use code. Keep the revocable device token in Keychain and provider credentials on the Mac. Pairing grants no data permission. Forward permitted inputs to OpenAI only.

Keep [pairing records and usage](0018-sqlite-and-semantic-recall.md) separate. Limit telemetry to token counts, estimated cost, latency, model and prompt version. For each [validation finding](0020-structured-report-verification.md), record a fixed reason code and severity, plus section and sentence position for removed sentences. Never record unknown keys, measurements or draft wording. Never persist report content, prompts, notes or health data on the BFF, including in error logs.

Sol receives [selected facts](../../deja-vu-bff/src/private/writer.ts) and permitted notes under local source labels. GPT-5.4 mini receives the same evidence and the draft. Check cancellation and device access before verification and before returning the result. The [provider request](../../deja-vu-bff/src/openai.ts) uses HTTPS, rejects redirects and sets `store: false`. Never forward the device token, request ID or reference date as metadata. Notes can themselves identify people.

### Retention and deletion

[OpenAI's API policy](https://developers.openai.com/api/docs/guides/your-data/) checked 18 December 2026 distinguishes saved Responses from abuse monitoring. Even with response storage disabled, prompts and outputs can enter abuse logs for up to 30 days by default, longer for legal or safety reasons. Encrypted prompt cache tensors may persist for up to 24 hours. Assume standard controls unless the project's settings are verified.

Withdrawing permission prevents future dispatch. It cannot recall submitted content or purge provider logs. Forgetting the Mac removes the local pairing. Revoke tokens on the Mac separately. [SQLite cleanup](../../deja-vu-bff/src/private/store.ts) runs at startup and hourly while serving. Expiry removes rows without guaranteeing physical erasure.

Before enabling transfers, verify certificate trust and revocation, test permission withdrawal and log expiry, and confirm the owner accepts the applicable retention terms.

### Spending and retries

Use the Mac's local calendar for [limits](../plan/roadmap.md#v60--private-reports). Reject other dates. Before dispatch, atomically reserve one attempt and an estimated cost across all paired devices. Keep only the random request ID hash, start time, mode and outstanding amount for [90 days](0018-sqlite-and-semantic-recall.md). Reusing an ID returns a local fallback without calling the provider again.

Count both calls as one attempt. Atomically settle Sol usage and check the remaining budget before reserving verification. Account for each call separately. Reserve the input byte count plus framing overhead and the full output allowance at trial rates. This is an estimate, not a billing guarantee. Replace it with the usage-based estimate even for rejected drafts. Unknown usage leaves the reservation in place for that month. A dispatched attempt consumes a daily slot even if the response is lost.

## Consequences

### Easier

- The athlete can compare the generated text with the original summary without leaving Daily.

### Harder

- A response can arrive after an edit or permission change. The app must recheck eligibility before display.
