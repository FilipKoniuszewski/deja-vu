# Déjà Vu handoff

[Project skills](../../AGENTS.md#project-skills) now cover design interviews, ADRs, report evaluation, code review and repository audits. Follow the [ADR template and index instructions](../adr/README.md#writing-a-decision). The next product step remains v5.4.

v5.4 · Keep Training and The next morning concise on Daily. Only clipped text expands. Use Explore similar mornings to inspect dates, measurements and sessions. Next, focus on the layout of the short report with the local fallback.

Browse the [decision index](../adr/README.md). [Report feedback](../adr/0016-report-feedback.md) and [future model evaluation](report-feedback.md) are planned. Daily still uses local copy. No report votes, training examples or personal uploads are collected.

v5.4 starts in Daily → Morning Report. Verify the match headline, separate recorded workout and day counts, Training and The next morning on iPhone. Check a double day, missing metadata, large text and a rating edit. The satisfaction follow-up uses the harder subset only. No native rebuild, AI calls or new device reads.

[ADR 0015](../adr/0015-report-writing.md) selects Sol and prompt C for fictional trials after an 18-call comparison. The selected route keeps incomplete weekly load or unsupported outcomes local. Daily remains on-device. The first v5.4 step updates the local report hierarchy.

The [six-scenario OpenAI trial](openai-scenarios.md) includes 18 attempts and two rejected Luna responses. Sol is the leading candidate. Keep missing-data wording local and review a more compact Daily layout before any display integration. No app changes or native rebuild.

The [first live OpenAI trial](openai-trial.md) ran six paid calls from a BFF script with fictional data. Sol gave the clearest joint observation. Recheck time windows and session units before choosing a model. Daily is unchanged. No native rebuild is required.

The [second fictional writing trial](report-writing.md#second-trial--today-in-context) adds sleep, check-in and optional weekly load comparison. Inspect prompts with `TZ=Europe/Warsaw bun scripts/report-prompts.ts` in the app package. Tests replay saved drafts. This offline script has no provider connection. For v5.4 avoid repeating numbers already visible on Daily.

v5.3 includes [two AI-written fictional reports and an evidence review](report-writing.md). This was a writing trial in the development session. No app or network integration. Review the copy before the v5.4 redesign. Source tokens cover comparison groups. A subset of dates needs local evidence for the specific observation.

v5.2 includes [report context v1 and two fictional examples](../adr/0014-report-context.md). Run `TZ=Europe/Warsaw bun scripts/report-examples.ts` in the app package. Daily remains unchanged. No native rebuild is required.

v5.1 ends with [report eligibility](../adr/0009-report-observations.md#report-eligibility). Daily can assess the current snapshot locally on demand. The visible preview is unchanged.

v5.1 now includes [joint HRV and rating evidence](../adr/0009-report-observations.md#joint-hrv-and-morning-ratings). Keep the shared sample size separate from both marginal counts and the subset with prior averages. No new UI, reads or native build.

v5.1 now includes [all four morning rating observations](../adr/0009-report-observations.md#morning-rating-evidence). Verify How you felt for 1, 3 and 7 days on iPhone. Lower muscle soreness counts as better. Daily and By load still highlight feeling rested. No new reads, UI changes or rebuild required.

v5.1 has started with [feeling-rested evidence](../adr/0009-report-observations.md#shared-feeling-rested-observation). Daily and details share the calculation. Check the same group, horizon and dates under Daily → Recovery and What happened next? Expand the observation to verify both scores and signed changes. The UI, thresholds and matching are unchanged. No native rebuild is required.

v5.1 now includes [workout evidence](../adr/0009-report-observations.md#shared-workout-observation). Daily caches both answers per rated workout without notes. Only details know the classified session count for the selected intensity. Check How training felt on a mixed day and after editing a rating. Switch horizons and confirm the same sessions stay visible.

The [Daily UI audit](ui-audit.md) now includes neutral check-in chevrons and a shared blue load scale. Compare Daily → HRV by load with Explore comparisons → By load on iPhone. On iPhone, swipe between today and an earlier day with a saved morning entry. Verify both start collapsed, expand and collapse smoothly with a long note, and only today has Edit. Try Find similar mornings on an earlier date and check the selected day after dismissal. Verify empty and unavailable workout states. No native rebuild is required.

Daily and detailed HRV summaries now share a [local observation](../adr/0009-report-observations.md#shared-hrv-observation). Compare the same dates, group and horizon when checking agreement. The interface and scoring are unchanged. See the [recovery audit](recovery-audit.md) and [HRV research TODO](hrv-research-todo.md).

Refresh data before comparing earlier results. Dates and counts may change when sleep reached a historical cutoff or rating timestamps were invalid. Scoring weights remain unchanged. Review [HRV context](../adr/0012-hrv-recovery-context.md) and [feedback storage](../adr/0013-workout-feedback.md). No native rebuild is required.

Check that the HRV by load placeholder starts at the same left edge as the title between Recovery and Explore, including larger text. Check skeletons for the initial HealthKit read, weekly load, check-ins, Daily report and VO₂ max chart. Refresh and save actions keep text feedback.

## Next step — verify Daily startup and latency on iPhone

Read or refresh the current week once with data, then relaunch. Check **Daily → Morning report** before workouts. Time the first summary and the update after saving or editing a morning check-in. Confirm that Trends and back reuses results, historical dates still search manually and the morning list stays fixed while reading. Check for layout jumps and verify overnight foreground behavior. See [ADR 0011](../adr/0011-daily-report.md).

Save zones while resting HR loads and confirm the open list keeps its dates and expanded card. Reopen after an unavailable refinement to verify retry. Check observation expansion, bold counts and right-aligned average change with larger text. Verify the headline counts remain visible with both Training and Recovery. A later check-in now extends only the ratings window. Workout counts load separately from the initial ranking.

Daily now shows the same training observation as the detailed report when one intensity group has at least three rated sessions across two matched days. Check the fallback to counts, edit a historical workout rating and revisit today. Compare the sentence against details for the same dates before refinement changes the ranking.

Check next-morning recovery in Daily for days with one, multiple or no recorded workouts. Both metrics use the same group with independent pair counts. Verify the overall fallback with sparse groups and the transition when metadata arrives. Check whether a low, typical or high load group replaces the count summary when it has equal or better coverage. Verify estimated loads, latency on first use, leaving Daily during scoring and returning after zone edits.

Expand **HRV vs. your average** under Recovery when all pairs have a baseline. Check the starting and next deviations. With incomplete coverage verify the fallback to ms. Check **Average HRV change** against all HRV pairs in the displayed group, including increases and unchanged readings. Verify the last line fits or expands with larger text.

Verify **Daily → Morning report → HRV by load** appears with two eligible groups even when the headline uses workout count. Tap a group and compare dates, starting values and next-morning changes with the one-day By load view for the same matches. Check that every row uses the same unit. With complete coverage verify percentages against expanded next-morning deviations and mean changes in ms in details. Otherwise verify all rows use ms. Check day counts, mean starting and next-morning HRV, estimate labels and alignment at larger text sizes. Verify both full dates on tap. Check pressed states and expansion with Reduce Motion on and off.

The earlier HRV milestone passed 216 app tests, typecheck and iOS export. Visual behavior and HealthKit latency still need device verification. The owner shared two v3.4 screenshots without personal memories. Verify swiping and View day once a matched date has an eligible personal entry.

## Device feedback and remaining checks

Report v3.5 builds on `3afd1ec` with subjective recovery, a shorter report, personal memories and automatic Daily startup.

Check **Similar mornings → What happened next?**. The collapsed report can show next-morning HRV direction. Expanding it shows the horizon tabs directly and keeps workout counts. Missing measurements and similarity scores are hidden. Under **Explore comparisons**, **How you felt** stays hidden with zero pairs. Expand it with one or more pairs and switch between 1, 3 and 7 days. Only check-ins saved and last edited by local noon qualify. A summary needs three pairs, independently for each load group in **By load**. No new check-in, HealthKit permission, ranking change or native build is needed.

Open **Similar mornings → What happened next? → Explore comparisons → Workouts on matched days**. Check **By load** latency and coverage on a phone with multiple sessions per day. Verify the three tabs fit on the device. Check **View details** on every tab with and without a chart. Switching tabs should collapse details. **How training felt** appears above all three tabs when eligible. Changing the horizon should recalculate HRV and preserve the workout feedback observation. Wait for the owner's feedback before expanding the report.

The HRV sentence works without check-ins. Each highlighted group requires three paired days at the selected horizon. The default **By count** view groups days by zero, one or multiple recorded workouts regardless of intensity. The separate **By intensity** view includes eligible single intensities and days without recorded workouts. Two or more groups trigger a shared zero-centered chart. One group gets a sentence alone. Mixed and unclassified days stay in the details for intensity only. [By load](../adr/0008-relative-daily-load.md) compares complete daily totals against the previous 42 local dates, requiring at least 12 scored training days. Its thresholds remain provisional. No ranking changes were made. Each day counts once.

[Training summary](../../deja-vu-app/src/recall/trainingSummary.ts) now highlights one count from the most rated eligible intensity group. Require three saved v2 ratings across at least two distinct matched dates within a group. A strict majority of harder-than-expected ratings takes precedence over satisfaction. Otherwise show the satisfied count. This provisional display rule is independent of the three-pair HRV rule. No new reads or ranking changes are involved.

## Current behavior

- **Daily** shows a morning report for today, sleep, HRV, Sleeping HR, Resting HR, personal comparisons, training load and workouts. Check-ins are stored in [SecureStore](../../deja-vu-app/src/checkin/store.ts) by local day or workout UUID. Morning notes have a blue accent. Workout cards use orange. Data sources sits below Refresh data.
- **HealthKit** supplies the selected sleep intervals, preferring AutoSleep and falling back to one Apple source. HRV and Sleeping HR use readings during sleep. Resting HR is a separate daily estimate. See [ADR 0007](../adr/0007-sleep-aligned-heart-metrics.md).
- **Trends** supports 7D, 30D, 90D and 1Y. HRV and Resting HR preserve gaps. VO₂ max connects measured points across gaps and labels earlier values with their date. The annual view uses weekly averages.
- **Similar mornings** ranks up to 20 of the preceding 365 dates at 75/100 or higher. [Search](../../deja-vu-app/src/recall/search.ts) returns an initial list. Opening the sheet starts background checks for eligible Sleeping HR and previous training. Apply the refined ranking automatically until the report or morning list opens. After that, keep the current dates fixed and reuse a completed refinement on reopening. [ADR 0005](../adr/0005-personalized-morning-similarity.md) documents the weights, coverage adjustment and examples. [compare.ts](../../deja-vu-app/src/recall/compare.ts) implements them.
- **Match Quality v2** uses Sleeping HR within Body when each night has at least three readings. A 5 bpm difference earns half credit for that feature. These are provisional choices. The cutoff and weights still need evaluation against the owner's history.
- **Similar morning cards** are collapsed by default. Dates include weekdays. **Compared with** shows historical values minus the selected morning's values. Score breakdown and Data quality were removed from the UI. Estimated workout counts remain visible.
- **Report v1** uses [morningReport.ts](../../deja-vu-app/src/recall/morningReport.ts) for workout counts and next-morning HRV direction. [SimilarMornings.tsx](../../deja-vu-app/src/recall/SimilarMornings.tsx) loads details on expansion. [TrainingOutcomes.tsx](../../deja-vu-app/src/recall/TrainingOutcomes.tsx) shows intensity groups and ratings. Follow-ups compare exact local dates at +1, +3 or +7 days. Counts refer to workouts on matched dates. Each day contributes at most one HRV pair.

## Open checks and later decisions

- Verify refined ranking latency, overnight sample coverage and the simplified comparison cards on iPhone. The owner previously reported long waits for workout matching. Keep first results responsive.
- Current sport zone settings apply to past workouts. Historical zone versions, changing check-in weights and further threshold calibration remain open.
- Real reports run locally without the demo server. Backend sync, Qdrant, embeddings, model-generated text and longer training blocks remain future decisions. Keep personal notes local. Revisit [the BFF decision](../adr/0002-mobile-bff.md) before any sync.
- See the [roadmap](roadmap.md), [implemented flows](../product/mvp-diagram.md), [product vision](../product/target-diagram.md) and [setup instructions](../../README.md).
