# Report feedback and training examples

[All decisions](README.md) · **ADR 0016**

| Status      | Date       | Author(s)          |
| ----------- | ---------- | ------------------ |
| Provisional | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Let the athlete rate a specific AI report once. Keep useful examples available for review on the phone.

## Context

An athlete may find a report useful, disagree with it or prefer to skip feedback. A future writing trial needs to distinguish those outcomes and identify exactly which report was shown.

## Decision

[Daily](0011-daily-report.md) accepts feedback on saved, verified reports. No model training runs in the app.

### Interaction

Place a single quiet row below a generated daily report. Use native accessible controls with the labels below. Keep the report readable without answering.

| Was this useful? | Result for this report                                                    |
| ---------------- | ------------------------------------------------------------------------- |
| 👍 Useful        | Save the report in **Useful** for review.                                 |
| 👎 Not useful    | Record negative feedback separately. No follow-up is required.            |
| Dismiss          | Hide the row. Leave the report unrated and exclude it from rating totals. |

Leaving the screen unanswered records no choice. A dismissal applies to that report version only. The local fallback has no model feedback row.

### Local record

- **Identity** · Key the response by immutable report version. Reopening or tapping twice cannot duplicate the example. Regeneration produces a separate version.
- **Rating time (v9)** · Record the time of the first **Useful** or **Not useful** choice on an AI report locally with the vote. An older unanswered version can receive a new rating. Leave existing votes undated and visible. Dismissals remain unrated. No ranking or model uses these choices.
- **History** · Save the displayed text, local reference day, save time, model and prompt version in [encrypted history](0018-sqlite-and-semantic-recall.md#report-history). The prose may paraphrase a note. Editing or deleting a source leaves historical versions unchanged. Confirm deletion of a version or the whole history separately.
- **Useful** · Keep a minimal input snapshot while feedback is pending and for useful reports. Include context version, summarized measures, ratings and aggregate observations. Exclude note fields, individual experiences, raw HealthKit records, workout identifiers and local lookup maps. This snapshot cannot reconstruct all input or establish whether a paraphrase was accurate.
- **Other choices** · Record the choice once on the existing version. Discard its evidence snapshot on a negative vote or dismissal. Deleting a version removes all three together.

## Consequences

### Easier

- A positive vote identifies a useful example for review. Personal examples stay on the phone by default.

### Harder

- A vote cannot certify accuracy or authorize export. Include difficult cases and reviewed corrections in [the training plan](../plan/report-feedback.md) to avoid learning only from popular answers.
- Before any export, define consent, deletion, retention, access and transport under [ADR 0002](0002-mobile-bff.md). Require separate permission for training use.
