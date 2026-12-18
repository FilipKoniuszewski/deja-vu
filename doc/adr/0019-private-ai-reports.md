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

### Consent and scope

Start with two reversible settings off. Enable numerical summaries first. Require separate permission for notes. Disabling AI stops new requests and preserves history. [Deleting saved versions and feedback](../plan/roadmap.md#v61--local-history-and-feedback) is a separate action.

Extend the [local context](0014-report-context.md) with approved notes from today’s check-in, matched mornings, their workouts and exact next mornings before the reference date. Exclude unrelated weekly notes, raw HealthKit records, workout identifiers and date lookups. Keep each note tied to its source.

### Transport and storage

Pair the iPhone with the Mac BFF over HTTPS using a single-use code. Keep the revocable device token in Keychain and provider credentials on the Mac. Pairing grants no data permission. Forward permitted inputs to OpenAI only.

Keep [pairing records and usage](0018-sqlite-and-semantic-recall.md) separate. Limit telemetry to token counts, estimated cost, latency, model and prompt version. Never persist report content, prompts, notes or health data on the BFF, including in error logs.

Before enabling transfers, verify certificate trust and revocation, document provider retention and deletion, and test permission withdrawal and log expiry.

## Consequences

### Easier

- The athlete can compare the generated text with the original summary without leaving Daily.

### Harder

- A response can arrive after an edit or permission change. The app must recheck eligibility before display.
