# The mobile BFF and the data boundary

[All decisions](README.md) · **ADR 0002**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-13 | Filip Koniuszewski |

> **Decision** · The demo backend serves fictional data. Personal HealthKit reads and reports stay on the phone.

## Context

HealthKit reads and basic statistics can run on the device. Future searches for similar experiences may use services that require private API keys. A backend for frontend (BFF) keeps the report format independent of service providers and lets us test calculations without a phone.

## Decision

The BFF calculates the statistics deterministically and returns them with matching mornings to the React Native app. The demo serves only fictional data.

HealthKit reads, physiological matching, check-ins and [local reports](0011-daily-report.md) work on the phone without the BFF. Separate decisions govern [private AI reports](0019-private-ai-reports.md) and [optional semantic recall](0021-morning-note-embeddings.md). Only the BFF will hold service keys.

## Consequences

### Easier

- The fictional demo can exercise the report contract without a phone or personal records.

### Harder

- The demo needs a connection. Revisit the BFF if the report stays entirely on the device.
- Before transmitting personal data, document scope, consent, retention, TLS and authentication in a separate decision. A shared secret embedded in the app cannot establish user identity.
