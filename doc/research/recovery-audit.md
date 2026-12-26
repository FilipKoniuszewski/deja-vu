# Recovery and decision audit · 16 December 2026

## Findings

Traced sleep windows, sample aggregation, eligibility, ranking, session identity, load classification and displayed follow-ups. Checked differences against individual pairs. The arithmetic includes unchanged pairs and is correct. Rounding each displayed mean separately can produce a 0.1 ms discrepancy. A larger decrease in a lighter group can coexist with a higher final reading.

- **Fixed** historical sleep clipped by each morning's cutoff could look complete when the batch ended later. Carry the per-night flag through scoring, history, trends and follow-ups. Preserve independent resting HR pairs.
- **Fixed** load reads could agree on session IDs despite different local dates. Check both. Reject failed scoring reads and invalid scores instead of relying on an incomplete history. Keep count-based observations available.
- **Fixed** matching and follow-ups now share timestamp validation. Preserve readable entries after a partial storage failure and retry incomplete Daily results.
- **Added** a common pre-match reference for both HRV readings and prior seven-day recorded load in eligible date details. Keep scoring weights, group thresholds and chronological cutoffs independent of outcomes.

## Negative control

Run `TZ=Europe/Warsaw bun run scripts/audit-recovery.ts` in deja-vu-app. The [script](../../deja-vu-app/scripts/audit-recovery.ts) reuses 100 synthetic histories across three references, with constant sleep, random HRV from 80 to 120 ms and no training effect. It runs initial matching and exact next-day pairing. Each reference yields 2,000 matches. The last historical date has no eligible follow-up.

| Reference (ms) | Pairs | Start (ms) | Next (ms) | Change (ms) | Lower | Next vs prior mean |
| -------------- | ----: | ---------: | --------: | ----------: | ----: | -----------------: |
| 80             | 1,991 |      81.90 |    100.28 |      +18.38 |  3.8% |             −0.73% |
| 100            | 1,992 |     100.10 |    100.30 |       +0.20 | 49.0% |             +0.18% |
| 120            | 1,990 |     117.31 |     99.90 |      −17.41 | 91.4% |             +1.00% |

Selection alone can create a strong directional pattern. These overlapping observations are illustrative. They do not measure an individual effect, compare load bands or validate the refined model. There is no basis here for tuning the ranking to force a particular ordering of load groups.

## Remaining checks

On iPhone, refresh and compare the same local dates across Daily, load details and Data sources. Check timestamps against the shared cutoff, including a late wake and a night reaching the cutoff exactly. Inspect group sizes after exclusions. Test incomplete baseline coverage, larger text, a zone edit and a failed read followed by reopening.

One recorded HRV sample still qualifies. Missing sleep segments can evade detection. A morning check-in can follow an early workout. Current zone boundaries apply retrospectively. No recorded workout cannot prove rest. Device coverage, sync timing and personal 28-day averages cannot be verified from screenshots.

## ADR inventory

| Decisions                                   | Result                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| 0001, 0006, 0010                            | Retain Bun, native linked series and the familiar mornings experience.             |
| 0002–0004                                   | Clarify local reports, rating eligibility and retrospective use of zones.          |
| 0005, 0007                                  | Document refinement timing and per-date cutoff handling.                           |
| 0008, 0009, 0011                            | Distinguish load details, count-based preview, Daily selection and retry behavior. |
| [0012](../adr/0012-hrv-recovery-context.md) | Record frozen HRV baselines and coverage requirements.                             |
| [0013](../adr/0013-workout-feedback.md)     | Record the previously implicit feedback migration and session denominator.         |
