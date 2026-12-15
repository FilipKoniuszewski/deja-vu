# Déjà Vu handoff

Updated 15 December 2026 after Match Quality v2 and the similar morning card cleanup.

## Next step — Déjà Vu Report v2

The owner wants short, useful answers about past experiences. Start with one local, deterministic improvement to **What happened next?**. Keep the existing ranking fixed while evaluating report copy.

Suggested first increment, pending device feedback:

1. Reuse [trainingSummary.ts](../../deja-vu-app/src/recall/trainingSummary.ts) when the expanded report has already loaded matched sessions. Add one short sentence about satisfaction or perceived difficulty by intensity. Avoid extra HealthKit requests on opening the list.
2. Use explicit denominators. A fictional example is “You were satisfied after 4 of 5 easy workouts you rated.” Use saved version 2 responses only. Decide how much evidence warrants a summary, document the choice and avoid broad conclusions from sparse feedback.
3. Test absent, skipped and legacy feedback, multiple sessions on a day, mixed intensities and missing follow-ups. Keep the detailed counts available and check readability on a narrow phone. Stop for feedback after this increment.

No v2 summary has been implemented. The minimum evidence rule for workout feedback remains open. The existing three-pair rule applies to the HRV narrative.

## Current behavior

- **Daily** shows sleep, HRV, Sleeping HR, Resting HR, personal comparisons, training load and workouts. Check-ins are stored in [SecureStore](../../deja-vu-app/src/checkin/store.ts) by local day or workout UUID. Historical morning check-ins have a blue accent. Workout cards use orange. Data sources sits below Refresh data.
- **HealthKit** supplies the selected sleep intervals, preferring AutoSleep and falling back to one Apple source. HRV and Sleeping HR use readings during sleep. Resting HR is a separate daily estimate. See [ADR 0007](../adr/0007-sleep-aligned-heart-metrics.md).
- **Trends** supports 7D, 30D, 90D and 1Y. HRV and Resting HR preserve gaps. VO₂ max connects measured points across gaps and labels earlier values with their date. The annual view uses weekly averages.
- **Similar mornings** ranks up to 20 of the preceding 365 dates at 75/100 or higher. [Search](../../deja-vu-app/src/recall/search.ts) returns an initial list and checks eligible Sleeping HR and previous training in the background. **Refine matches** applies the new ranking. [ADR 0005](../adr/0005-personalized-morning-similarity.md) documents the weights, coverage adjustment and examples. [compare.ts](../../deja-vu-app/src/recall/compare.ts) implements them.
- **Match Quality v2** uses Sleeping HR within Body when each night has at least three readings. A 5 bpm difference earns half credit for that feature. These are provisional choices. The cutoff and weights still need evaluation against the owner's history.
- **Similar morning cards** are collapsed by default. Dates include weekdays. **Compared with** shows historical values minus the selected morning's values. Score breakdown and Data quality were removed from the UI. Estimated workout counts remain visible.
- **Report v1** uses [morningReport.ts](../../deja-vu-app/src/recall/morningReport.ts) for workout counts and next-morning HRV direction. [SimilarMornings.tsx](../../deja-vu-app/src/recall/SimilarMornings.tsx) loads details on expansion. [TrainingOutcomes.tsx](../../deja-vu-app/src/recall/TrainingOutcomes.tsx) shows intensity groups and ratings. Follow-ups compare exact local dates at +1, +3 or +7 days. Counts refer to workouts on matched dates. Each day contributes at most one HRV pair.

## Open checks and later decisions

- Verify refined ranking latency, overnight sample coverage and the simplified comparison cards on iPhone. The owner previously reported long waits for workout matching. Keep first results responsive.
- Current sport zone settings apply to past workouts. Historical zone versions, changing check-in weights and further threshold calibration remain open.
- Real reports run locally without the demo server. Backend sync, Qdrant, embeddings, model-generated text and longer training blocks remain future decisions. Keep personal notes local. Revisit [the BFF decision](../adr/0002-mobile-bff.md) before any sync.
- See the [roadmap](roadmap.md), [implemented flows](../product/mvp-diagram.md), [product vision](../product/target-diagram.md) and [setup instructions](../../README.md).
