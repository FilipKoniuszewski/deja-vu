# Product roadmap

See the [current app](../../README.md), [implemented data flow](../product/mvp-diagram.md) and [longer-term vision](../product/target-diagram.md).

## Now · v5.4 · Morning Report

Make the most useful historical observation easy to read on Daily. Keep workout and day counts distinct. Keep dates and individual sessions in Explore. Preserve a useful local summary when ratings or measurements are missing.

Compare a compact two-paragraph preview with the existing local report. Validate the layout, accessibility and latency [on iPhone](../product/iphone-checks.md) before choosing the final design.

## Next · v6 · Private reports

These are open design decisions. Personal reports currently run on the phone.

1. Resolve the [data boundary](../adr/0002-mobile-bff.md) before any transfer. Define consent, authentication, TLS, logging, retention and deletion.
2. Derive a minimal versioned [report context](../adr/0014-report-context.md) from the selected Daily snapshot. Keep notes, raw records, workout identifiers and date lookups local. Preserve the exact evidence behind joint claims.
3. Validate counts, units, time windows and overlapping samples before display. Keep the local report when offline or when a response is invalid, stale or unavailable. Reassess the [fictional trial guard](../adr/0015-report-writing.md#fallback) for incomplete weekly load.
4. Measure latency and cost. Consider reuse by date, relevant inputs, model and prompt version. Invalidate results after meaningful edits.

## Later · Feedback and evaluation

Offer [optional feedback](../adr/0016-report-feedback.md) only for generated reports. Review accuracy independently of usefulness. Follow the [evaluation plan](report-feedback.md) before considering another writer or fine-tuning.

## Open research

- Evaluate similarity thresholds, check-in weights, sparse sampling and [HRV hypotheses](../research/hrv-research-todo.md) against held-out dates. Account for [selection effects](../research/recovery-audit.md#negative-control).
- Check historical workout coverage and relative load thresholds. Current sport zones apply retrospectively. Consider versioning them.
- Explore retrieval across approved notes only after resolving privacy. Longer training blocks, race preparation and comebacks remain ideas.
