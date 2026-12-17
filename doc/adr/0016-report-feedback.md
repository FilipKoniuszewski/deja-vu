# Report feedback and training examples

[All decisions](README.md) · **ADR 0016** · Planned · 2026-12-17

> **Decision** · Let the athlete rate a specific AI report once. Keep useful examples available for review on the phone.

## Interaction

Place a single quiet row below a generated daily report. Use native accessible controls with the labels below. Keep the report readable without answering.

| Was this useful? | Result for this report |
| --- | --- |
| 👍 Useful | Save the report in **Useful** for review. |
| 👎 Not useful | Record negative feedback separately. No follow-up is required. |
| Dismiss | Hide the row. Leave the report unrated and exclude it from rating totals. |

Leaving the screen unanswered records no choice. A dismissal applies to that report version only. The local fallback has no model feedback row.

## Local record

- **Identity** · Key the response by immutable report version. Reopening or tapping twice cannot duplicate the example. Regeneration produces a separate version.
- **Useful** · Retain the displayed text, minimal input snapshot, context version, model and prompt version together. Exclude notes, raw HealthKit records and workout identifiers. The snapshot can still contain sensitive information.
- **Other choices** · Store only the version and choice for a negative vote or dismissal. Support removing a saved example and its linked snapshot.

## Consequences

A positive vote signals usefulness. It does not certify accuracy or authorize export. Review [the training plan](../plan/report-feedback.md) before selecting examples. Include difficult cases and reviewed corrections to avoid learning only from popular answers.

Personal examples stay on the phone by default. Before any export, define consent, deletion, retention, access and transport under [ADR 0002](0002-mobile-bff.md). Require separate permission for training use.

This decision describes a future feature. [Daily](0011-daily-report.md) currently generates local summaries. No feedback database or model training runs in the app.
