# Keep personal AI reports optional on Daily

[All decisions](README.md) · **ADR 0019**

| Status | Date | Author(s) |
| --- | --- | --- |
| Planned | 2026-12-18 | Filip Koniuszewski |

> **Decision** · Replace only the Daily narrative with a validated AI report and keep the local summary available on demand.

## Context

The athlete wants a concise interpretation of personal experience without losing access to the underlying observations. The [current BFF](0002-mobile-bff.md) serves fictional data. This plan does not authorize personal transfers or paid trials.

## Decision

### Display

Show the [local summary](0011-daily-report.md) immediately and throughout generation. Check the response against the current snapshot, permissions, counts, units, time windows and shared evidence. Only a valid, current response replaces the narrative. Keep the match and workout counts, HRV controls and Explore in place. Offer the local narrative through a disclosure without repeating the shared controls.

Keep local content when offline, blocked by limits or missing [eligible evidence](0015-report-writing.md#fallback). Discard invalid or stale responses. After a check-in edit, offer manual regeneration. Follow the [generation and retry rules](../plan/roadmap.md#v60--private-reports).

The [mobile session](../../deja-vu-app/src/recall/reportSession.ts) reuses the latest verified narrative in memory only for the same local day, evidence, selection and permissions. Discard in-flight work on navigation, backgrounding, edits or permission changes. Keep only the day, random request ID and retry status in a device-only Keychain entry for the current attempt. Reuse an unreachable attempt’s ID. After a response, require a manual request if the narrative is no longer available.

### Consent and scope

Keep preview and live permissions separate. Start with two reversible settings off. Enable numerical summaries first. Require separate permission for notes. Turning off summaries clears note permission. Turning off notes alone preserves summaries. Store the [choice](../../deja-vu-app/src/pairing/privacy.ts) in device-only Keychain for the paired HTTPS origin. A new pairing starts with both permissions off. Clear the choice on local removal or confirmed revocation. A failed or unrecognized read grants nothing. Disabling AI stops new requests and preserves history. [Deleting saved versions and feedback](../plan/roadmap.md#v61--local-history-and-feedback) is a separate action.

Extend the [local context](0014-report-context.md) with approved notes from today’s check-in, matched mornings, their workouts and exact next mornings before the reference date. Exclude unrelated weekly notes, raw HealthKit records, workout identifiers and date lookups. Keep each note tied to its source.

### Transport and storage

Pair the iPhone with the Mac BFF over HTTPS using a single-use code. Keep the revocable device token in Keychain and provider credentials on the Mac. Pairing grants no data permission. Forward permitted inputs to OpenAI only.

Keep [pairing records and usage](0018-sqlite-and-semantic-recall.md) separate. Limit telemetry to token counts, estimated cost, latency, model and prompt version. For each [validation finding](0015-report-writing.md#cited-prose), a rejected draft or a warning on a shown report, also keep the rule, its severity, section, sentence position, local source key and at most one short term: a word from the validator's fixed vocabularies, a character code, a schema path or a word count. Never record unknown keys, measurements or draft wording. Never persist report content, prompts, notes or health data on the BFF, including in error logs.

The [writer](../../deja-vu-bff/src/private/writer.ts) sends selected facts and permitted note text under local source labels. The [provider request](../../deja-vu-bff/src/openai.ts) uses HTTPS, rejects redirects and sets `store: false`. Never forward the device token, request ID or reference date as metadata. Notes can themselves identify people.

### Retention and deletion

[OpenAI's API policy](https://developers.openai.com/api/docs/guides/your-data/) checked 18 December 2026 distinguishes saved Responses from abuse monitoring. Even with response storage disabled, prompts and outputs can enter abuse logs for up to 30 days by default, longer for legal or safety reasons. Encrypted prompt cache tensors may persist for up to 24 hours. Assume standard controls unless the project's settings are verified.

Withdrawing permission prevents future dispatch. It cannot recall submitted content or purge provider logs. Forgetting the Mac removes the local pairing. Revoke tokens on the Mac separately. [SQLite cleanup](../../deja-vu-bff/src/private/store.ts) runs at startup and hourly while serving. Expiry removes rows without guaranteeing physical erasure.

Before enabling transfers, verify certificate trust and revocation, test permission withdrawal and log expiry, and confirm the owner accepts the applicable retention terms.

### Spending and retries

Use the Mac's local calendar for [limits](../plan/roadmap.md#v60--private-reports). Reject other dates. Before dispatch, atomically reserve one attempt and an estimated cost across all paired devices. Keep only the random request ID hash, start time, mode and outstanding amount for [90 days](0018-sqlite-and-semantic-recall.md). Reusing an ID returns a local fallback without calling the provider again.

Reserve the input byte count plus framing overhead and the full output allowance at trial rates. This is an estimate, not a billing guarantee. Replace it with the usage-based estimate even for rejected drafts. Unknown usage leaves the reservation in place for that month. A dispatched attempt consumes a daily slot even if the response is lost.

## Consequences

### Easier

- The athlete can compare the generated text with the original summary without leaving Daily.

### Harder

- A response can arrive after an edit or permission change. The app must recheck eligibility before display.
