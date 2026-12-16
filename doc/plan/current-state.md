# Déjà Vu handoff

Updated 16 December 2026 after Report v3.5.

## Next step — verify Daily startup and latency on iPhone

Read or refresh the current week once with data, then relaunch. Check **Daily → Morning report** before workouts. Time the first summary and the update after saving or editing a morning check-in. Confirm that Trends and back reuses results, historical dates still search manually and the morning list stays fixed while reading. Check for layout jumps and verify overnight foreground behavior. See [ADR 0011](../adr/0011-daily-report.md).

171 tests, typecheck and iOS export passed. Visual behavior and HealthKit latency still need device verification. The owner shared two v3.4 screenshots without personal memories. Verify swiping and View day once a matched date has an eligible personal entry.

## Device feedback and remaining checks

Report v3.5 builds on `3afd1ec` with subjective recovery, a shorter report, personal memories and automatic Daily startup.

Check **Similar mornings → What happened next?**. The collapsed report can show next-morning HRV direction. Expanding it shows the horizon tabs directly and keeps workout counts. Missing measurements and similarity scores are hidden. Under **Explore comparisons**, **How you felt** stays hidden with zero pairs. Expand it with one or more pairs and switch between 1, 3 and 7 days. Only check-ins saved and last edited by local noon qualify. A summary needs three pairs, independently for each load group in **By load**. No new check-in, HealthKit permission, ranking change or native build is needed.

Open **Similar mornings → What happened next? → Explore comparisons → Workouts on matched days**. Check **By load** latency and coverage on a phone with multiple sessions per day. Verify the three tabs fit on the device. Check **View details** on every tab with and without a chart. Switching tabs should collapse details. **How training felt** appears above all three tabs when eligible. Changing the horizon should recalculate HRV and preserve the workout feedback observation. Wait for the owner's feedback before expanding the report.

The HRV sentence works without check-ins. Each highlighted group requires three paired days at the selected horizon. The default **By count** view groups days by zero, one or multiple recorded workouts regardless of intensity. The separate **By intensity** view includes eligible single intensities and days without recorded workouts. Two or more groups trigger a shared zero-centered chart. One group gets a sentence alone. Mixed and unclassified days stay in the details for intensity only. [By load](../adr/0008-relative-daily-load.md) compares complete daily totals against the previous 42 local dates, requiring at least 12 scored training days. Its thresholds remain provisional. No ranking changes were made. Each day counts once.

[Training summary](../../deja-vu-app/src/recall/trainingSummary.ts) now highlights one count from the most rated eligible intensity group. Require three saved v2 ratings across at least two distinct matched dates within a group. A strict majority of harder-than-expected ratings takes precedence over satisfaction. Otherwise show the satisfied count. This provisional display rule is independent of the three-pair HRV rule. No new reads or ranking changes are involved.

## Current behavior

- **Daily** shows a morning report for today, sleep, HRV, Sleeping HR, Resting HR, personal comparisons, training load and workouts. Check-ins are stored in [SecureStore](../../deja-vu-app/src/checkin/store.ts) by local day or workout UUID. Historical morning check-ins have a blue accent. Workout cards use orange. Data sources sits below Refresh data.
- **HealthKit** supplies the selected sleep intervals, preferring AutoSleep and falling back to one Apple source. HRV and Sleeping HR use readings during sleep. Resting HR is a separate daily estimate. See [ADR 0007](../adr/0007-sleep-aligned-heart-metrics.md).
- **Trends** supports 7D, 30D, 90D and 1Y. HRV and Resting HR preserve gaps. VO₂ max connects measured points across gaps and labels earlier values with their date. The annual view uses weekly averages.
- **Similar mornings** ranks up to 20 of the preceding 365 dates at 75/100 or higher. [Search](../../deja-vu-app/src/recall/search.ts) returns an initial list and checks eligible Sleeping HR and previous training in the background. Apply the refined ranking automatically until the report or morning list opens. After that, keep the current dates fixed and reuse a completed refinement on reopening. [ADR 0005](../adr/0005-personalized-morning-similarity.md) documents the weights, coverage adjustment and examples. [compare.ts](../../deja-vu-app/src/recall/compare.ts) implements them.
- **Match Quality v2** uses Sleeping HR within Body when each night has at least three readings. A 5 bpm difference earns half credit for that feature. These are provisional choices. The cutoff and weights still need evaluation against the owner's history.
- **Similar morning cards** are collapsed by default. Dates include weekdays. **Compared with** shows historical values minus the selected morning's values. Score breakdown and Data quality were removed from the UI. Estimated workout counts remain visible.
- **Report v1** uses [morningReport.ts](../../deja-vu-app/src/recall/morningReport.ts) for workout counts and next-morning HRV direction. [SimilarMornings.tsx](../../deja-vu-app/src/recall/SimilarMornings.tsx) loads details on expansion. [TrainingOutcomes.tsx](../../deja-vu-app/src/recall/TrainingOutcomes.tsx) shows intensity groups and ratings. Follow-ups compare exact local dates at +1, +3 or +7 days. Counts refer to workouts on matched dates. Each day contributes at most one HRV pair.

## Open checks and later decisions

- Verify refined ranking latency, overnight sample coverage and the simplified comparison cards on iPhone. The owner previously reported long waits for workout matching. Keep first results responsive.
- Current sport zone settings apply to past workouts. Historical zone versions, changing check-in weights and further threshold calibration remain open.
- Real reports run locally without the demo server. Backend sync, Qdrant, embeddings, model-generated text and longer training blocks remain future decisions. Keep personal notes local. Revisit [the BFF decision](../adr/0002-mobile-bff.md) before any sync.
- See the [roadmap](roadmap.md), [implemented flows](../product/mvp-diagram.md), [product vision](../product/target-diagram.md) and [setup instructions](../../README.md).
