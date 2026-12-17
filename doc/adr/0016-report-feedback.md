# Report feedback and training examples

[All decisions](README.md) · **ADR 0016**

| Status | Date | Author(s) |
| --- | --- | --- |
| Planned | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Let the athlete rate a specific AI report once. Keep useful examples available for review on the phone.

## Context

An athlete may find a report useful, disagree with it or prefer to skip feedback. A future writing trial needs to distinguish those outcomes and identify exactly which report was shown.

## Decision

This decision describes a future feature. [Daily](0011-daily-report.md) currently generates local summaries. No feedback database or model training runs in the app.

### Interaction

Place a single quiet row below a generated daily report. Use native accessible controls with the labels below. Keep the report readable without answering.

| Was this useful? | Result for this report |
| --- | --- |
| 👍 Useful | Save the report in **Useful** for review. |
| 👎 Not useful | Record negative feedback separately. No follow-up is required. |
| Dismiss | Hide the row. Leave the report unrated and exclude it from rating totals. |

Leaving the screen unanswered records no choice. A dismissal applies to that report version only. The local fallback has no model feedback row.

### Local record

- **Identity** · Key the response by immutable report version. Reopening or tapping twice cannot duplicate the example. Regeneration produces a separate version.
- **Useful** · Retain the displayed text, minimal input snapshot, context version, model and prompt version together. Exclude notes, raw HealthKit records and workout identifiers. The snapshot can still contain sensitive information.
- **Other choices** · Store only the version and choice for a negative vote or dismissal. Support removing a saved example and its linked snapshot.

## Consequences

### Easier

- A positive vote identifies a useful example for review. Personal examples stay on the phone by default.

### Harder

- A vote cannot certify accuracy or authorize export. Include difficult cases and reviewed corrections in [the training plan](../plan/report-feedback.md) to avoid learning only from popular answers.
- Before any export, define consent, deletion, retention, access and transport under [ADR 0002](0002-mobile-bff.md). Require separate permission for training use.
