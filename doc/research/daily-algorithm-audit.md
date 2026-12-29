# What a similar morning can tell us

29 December 2026 · [Development plan](../plan/roadmap.md#next-steps-for-daily) · [Target report](../product/morning-report.md)

**In a test with seven matched mornings, the phone omitted one rise in HRV.** Missing next-day readings removed training dates from the comparison group, including dates with usable results three and seven days later. The local fix restores the full group before the report is written.

This is a snapshot of `dacb237` on `main`, five commits after the [last documented Stable build](../agent/current-state.md#release-verification) at `4677e14`. Three of those commits changed reports. The only initial working tree entry was an untracked web prototype, independent of both packages. Deployment state was not queried. The examples below use fictional inputs. Source line links refer to the audited revision.

## Local changes after the audit

- [Daily tests](../../deja-vu-app/src/recall/__tests__/dailyReport.test.js) now preserve the seven-date denominator and apply the coverage threshold separately to HRV, ratings and shared pairs. The corrected example passed the backend request validator and produced the expected evidence locally.
- [Training comparisons](../../deja-vu-app/src/recall/__tests__/recordedTraining.test.js) now answer direct questions within the requested sport and keep smaller HR samples traceable. [Sequence tests](../../deja-vu-app/src/recall/__tests__/yearHistory.test.js) check the last edit on both days.
- [Health and storage tests](../../deja-vu-app/src/health/__tests__/readHealth.test.js) cover the workout completion boundary, retrying failed check-in reads and keeping the count summary when optional load data is unavailable. An unreadable check-in on a day without a comparable night cannot by itself invalidate the ranking. A changed workout list still stops the report.
- The [overnight HRV check](#overnight-hrv) caught a source selection error. The averaging rule and the ranking weights remain unchanged. The [Daily follow-up](#daily-follow-up) tests how to show one documented experience. No release was made.

## 1. Count the right days

**Reproduced from Daily to the backend's evidence table.** Fix seven matched mornings 8, 16, 24, 32, 40, 48 and 56 local days before the reference. Each starts at 65 ms. The two most recent dates have one ride apiece, the others two. Every ride scores 120 points. Each unmatched day in the preceding 99 days has one 30-point workout. All seven matched dates qualify as high load under [ADR 0008](../adr/0008-relative-daily-load.md). Supply no historical ratings. Use a skipped check-in on the reference day and simulated consent with `{ reports: true, notes: true }` to exercise the later horizons.

| Follow-up | Readings in match order (ms) | Phone evidence at `dacb237` | With all seven dates classified |
| --- | --- | --- | --- |
| Next morning | 55, 55, 55, missing × 4 | 3 falls in 3 pairs, 3 eligible | 3 pairs from 7 eligible. Keep in details only. |
| Third morning | 55, 55, 55, 80, missing × 3 | 3 falls in 3 pairs, 3 eligible | 3 falls and 1 rise in 4 pairs from 7 eligible. |
| Seventh morning | Same as third | 3 falls in 3 pairs, 3 eligible | 3 falls and 1 rise in 4 pairs from 7 eligible. |

The phone should keep two numbers. **3 of 4** describes a direction among measured pairs. **4 of 7** describes how much of the group was measured. An absent pair contributes to neither direction.

- [Daily's load request](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/dailyReport.ts#L325) asks for dates selected by next-morning HRV or check-in availability. [The classifier](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/readTrainingOutcomes.ts#L87) can read other dates as background without assigning them a group. [Group selection](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/reportObservations.ts#L55) then treats the subset as the complete group.
- [The snapshot](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/dailySnapshot.ts#L154) reuses the map for [both later horizons](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/followUps.ts#L55). Both versions passed the [request validator](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-bff/src/private/context.ts#L445). The [writer input](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-bff/src/private/writer.ts#L163) contained the 3/3 next-morning direction without the eligible group size. The later horizons included both counts. Dates are private, so the server cannot reconstruct the missing members.
- **Regression check.** Freeze eligibility by date and recorded work before inspecting results. Add and then remove a fourth next-day reading of 55 ms. Assert identical third- and seventh-day groups, counts and local source dates. Repeat with no usable next-day pairs, a partial read and a reference-day follow-up. Preserve cancellation and reject a changed workout list.
- **Local discrepancy.** With all seven classified, [the local preview](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/dailyReport.ts#L431) still reported a fall in 3 of 3 and an average of −10 ms. [Coverage](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/reportQuality.ts#L45) placed those readings in details. Apply the same rule independently to HRV, ratings and their intersection. Check 3/7, 3/6 and 2/2. Keep the measurements available in Explore.

## 2. Preserve timing, sport and source dates

Each row describes a reproduced failure at `dacb237` and the check used for the local fix. Their frequency on an athlete's phone is unknown.

| Where | Controlled change and observed result | Smallest change and acceptance check |
| --- | --- | --- |
| [Stored check-in time](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/yearHistory.ts#L199) → [energy after consecutive days](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/sequenceRecovery.ts#L59) | A check-in saved at 08:00, edited at 11:30 after a 10:00–11:00 ride, still represents the pre-ride state. Changing energy from 4 to 1 changed the count of falls from 3/3 to 2/3. A first save at 11:30 correctly excluded it. | Check the last edit before the first workout on **both** dates. Keep the original creation time for claims that a following check-in occurred after a workout. Excluding one of three pairs must suppress this comparison. |
| [Similar workouts](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/training/readTraining.ts#L71) vs [Daily](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/trainingSummary.ts#L31) | Feedback first saved one millisecond after the start of a ride, edited at its end, appeared in the comparison sheet. Daily rejected it. | Use the same timestamp check with the indexed workout end. Accept a first save exactly at completion. Reject early saves and reference-day edits. |
| [Daily's chosen intensity](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/dailyReport.ts#L248) → [sport filter](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/recordedTraining.ts#L250) | Keep seven matched dates and three rated high-zone rides. With two rated low-zone runs the direct cycling question gets all three difficulty ratings. With four runs the global group changes and only Recovery remains. | For direct questions filter the existing rated sessions by sport **before** choosing intensity. Keep the three-session, two-date rule. Adding unrelated runs must preserve both difficulty and satisfaction answers about rides and their sources. Keep the general report path unchanged. |
| [Workout HR](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/measuredTraining.ts#L290) → [source dates](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/measuredTraining.ts#L329) | Four pairs at 200 W, three with both HR readings. The text correctly compares 150 and 140 bpm for 3/4. Moving the missing HR reading to another pair leaves both four-date lists unchanged. | Keep the full power sample and identify the smaller HR subset locally. Swap the missing date and verify that only the HR sources change, including after reopening history. |
| [Rating reads](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/search.ts#L30) → [cached ranking](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/dailyReport.ts#L80) | With identical physiology, one failed Keychain read for 22 March made it tie 31 March at 93.33. A repeat lookup on the same snapshot still preferred 31 March after access returned. A fresh snapshot put 22 March first at 100. | Distinguish an unavailable read from an absent entry. Retry on the next visit. Preserve the open list and saved report. Test a transient failure separately from a skipped check-in. |

**Unresolved identity rule.** A second UUID for an identical Monday run in a Monday/Wednesday week took recorded time from 120 to 180 minutes, load from 80 to 120 points and [similar weeks](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/training/match.ts#L181) from one to zero. [HealthKit ingestion](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/health/workouts.ts#L154) deduplicates UUIDs. [Diagnostics](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/settings/coverage.ts#L31) flag matching activity and times. Two records alone cannot identify which HR stream or rating to keep. Compare results with and without exact copies on fictional data first. Include distinct double sessions, conflicting ratings and overlapping activities. Preserve originals.

## Overnight HRV

Déjà Vu uses [HealthKit SDNN](https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/heartratevariabilitysdnn) in milliseconds. It takes the arithmetic mean of valid positive samples from one source starting inside recorded sleep, excluding wake intervals. It rounds once per night. Each complete night gets equal weight in the previous 28 local days, with at least 14 required. See [the sleep rule](../adr/0007-sleep-aligned-heart-metrics.md) and [baseline calculation](../../deja-vu-app/src/health/baseline.ts).

In a fictional case, AutoSleep recorded only a 19:00–20:00 nap. Apple recorded sleep from 23:00 to 07:00. Source priority previously let the nap's single 180 ms reading win. The fix excludes separate blocks ending before midnight on the wake date. The overnight samples of 60, 62, 64 and 66 ms give **63 ms**. [Boundary tests](../../deja-vu-app/src/sleep/__tests__/nights.test.js) preserve a block ending exactly at midnight and the evening part of overnight sleep.

An isolated read-only check on Dev independently rebuilt sleep intervals and sample selection from HealthKit and checked overnight means, prior averages and percentage changes on the device. Only technical verdicts left the device. Agreement checks the calculation. It cannot establish sensor accuracy or clinical meaning.

## 3. Test the original product question

### Have I felt like this before?

The [score](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/compare.ts#L203) follows [ADR 0005](../adr/0005-personalized-morning-similarity.md). Its interpretation needs testing. Use 20 July 2026, 300 minutes of sleep, HRV 55 ms, energy, motivation and feeling rested at 1/5, soreness at 5/5. Use no prior baseline, heart rate or training context. Vary one earlier morning at a time.

| Earlier ratings | Score at identical sleep and HRV | Cases passing 75 across 425 combinations |
| --- | ---: | ---: |
| All four agree | 100.00 | 333 |
| Only energy reversed | 94.67 | 257 |
| Energy and feeling rested reversed | 89.33 | 183 |
| All four reversed | 78.67 | 37 |
| No check-in | 93.33 | 237 |

To reproduce, call `compareMornings` with a single earlier date ten days back for each integer HRV offset from −8 to +8 ms and each sleep offset from −60 to +60 minutes in five-minute steps. Keep the other values fixed. This grid describes the scoring rule. It gives no estimate of real-world prevalence.

In a separate competition, give the matching check-in 59 ms and the same sleep. Its 90.67 loses to each of 20 unrated dates with identical physiology spaced seven days apart. It falls outside the top 20. The [30-day replay](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/settings/replay.ts#L53) omits check-ins and refinement, so a good replay count cannot validate this trade-off.

### What did I do, and how did it go?

With one match and one rated ride, [local Daily](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/dailyReport.ts#L212) made zero feedback reads and showed “You logged 1 workout on that day.” This protects the group threshold. The athlete still has to open [Explore](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/useExplorer.ts#L62) to discover how the ride felt. Test a separate dated example offline. A note about planned intervals and a recorded ride only establish the plan and the ride.

### Can a correct observation still mislead?

Replayed the [negative control](recovery-audit.md#negative-control) through [the local addition to an omitted Recovery section](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/recall/omittedRecovery.ts#L47). The synthetic history has random HRV, constant sleep and no workout effect. Each row uses the same 100 histories. The draft always omitted Recovery. This measures a deterministic fallback conditional on omission, independent of how often the writer actually omits it.

| Reference HRV | Added a fall | Added a rise | No addition | Mean change over all pairs | Next vs fixed prior average |
| --- | ---: | ---: | ---: | ---: | ---: |
| 80 ms | 0 | 100 | 0 | +18.38 ms | −0.73% |
| 100 ms | 37 | 40 | 23 | +0.20 ms | +0.18% |
| 120 ms | 100 | 0 | 0 | −17.41 ms | +1.00% |

In the first 120 ms case the text reported 19 falls in 20 comparisons. The group started 17.6% above its prior average and ended 2.1% below. Selection alone can make a change look consistent. Test showing the endpoint alongside the change when the same pairs have baselines. Leave the direction and denominator intact. Avoid inferring a training effect or prescribing a workout.

Run `TZ=Europe/Warsaw bun run scripts/audit-recovery.ts` in `deja-vu-app` to reproduce the paired statistics and local additions in this control. The [script](../../deja-vu-app/scripts/audit-recovery.ts) uses a fixed seed, a skipped check-in and an omitted section in a synthetic draft.

## Daily follow-up

**Finding a date.** Ten [fictional scenarios](../../deja-vu-app/scripts/heldOutMornings.ts) were labelled independently before scoring. Six had a relevant earlier morning. The task was to find similar reported feelings given a comparable night. Missing ratings do not disqualify a day from the general physiological comparison.

| Selection | First of 6 | Within 5 | Within 20 | Returned a date when none qualified |
| --- | ---: | ---: | ---: | ---: |
| Ordinary group ranking | 3 | 5 | 5 | 3 of 4 |
| Filter check-ins within the top 20 | 5 | 5 | 5 | 0 of 4 |
| Select comparable check-ins before the cap | 6 | 6 | 6 | 0 of 4 |

The [retrieval script](../../deja-vu-app/scripts/audit-mornings.ts) gave the same counts with a constant shared sleeping heart rate. This small simulation tests date selection only. It leaves out real training variation and reader preferences. [Daily tests](../../deja-vu-app/src/recall/__tests__/dailyExperience.test.js) separately check session timing, missing feedback, source isolation and the next morning. A date outside the group can appear only in the labelled local example. An eight-session limit on additional feedback reads can leave some earlier examples undiscovered.

**Overlapping recordings.** A second [control](../../deja-vu-app/scripts/audit-duplicates.ts) uses fixed heart rate zones. Repeating the same ID left 120 minutes, 240 points and one similar week. A new ID for the same run produced 180 minutes, 360 points and zero similar weeks. Conflicting ratings created a raw 2/3 satisfaction count. Daily now omits both overlapping recordings of that sport from its rated comparison, including when one starts a minute later. A separate second run still qualifies. This can hide genuine overlaps. Counts and loads can still include duplicates.

**HRV endpoint.** In the 120 ms control all 100 local additions now show the average deviation from baseline alongside the direction. Each contributing date must have the same baseline for its start and end. The endpoint, HRV and any combined observation must cover the same dates.

**Dev iPhone.** An isolated screen rendered the card with fictional input. A separate read-only timing probe measured 6.12 seconds for optional load classification with a cold cache. With the new budget, that step returned to workout counts after 3.02 seconds and again on retry. In another run after the six-second ranking pass, classification completed in 2.59 seconds. These are individual timings for one step. The device returned technical results only. A simulated React check exercised the date callback with and without a saved report and checked the disabled state during navigation.

## Verification boundary

Offline with Bun 1.4.5 in Europe/Warsaw. At the audited revision, 467 focused app tests and 82 private backend tests passed. After the Daily follow-up, the expanded selection below included sleep tests and passed 497 app tests, 82 private backend tests and both typechecks. Tests cover overlaps across midnight, including a recording that starts outside the matched dates. Simulated React checks verified that an edited check-in invalidates the displayed example even if the new search fails and that the summary passed to history after retry matches Daily on returning from Explore.

```sh
# deja-vu-app
TZ=Europe/Warsaw bun test src/recall src/training src/health src/sleep src/checkin src/settings src/history src/sync
bun run typecheck
TZ=Europe/Warsaw bun --no-env-file scripts/audit-mornings.ts
TZ=Europe/Warsaw bun --no-env-file scripts/audit-duplicates.ts
TZ=Europe/Warsaw bun --no-env-file scripts/audit-recovery.ts

# deja-vu-bff
TZ=Europe/Warsaw bun test src/private
bun run typecheck
```

The untracked web prototype was removed from the workspace. The app still needs React Native Web, React DOM and Vite for [Storybook](../../deja-vu-app/.storybook/main.ts). Nitro Modules is a peer dependency of the HealthKit bridge. The [backend report tests](../../deja-vu-bff/src/private/__tests__/report.test.ts) still use the app's fictional note fixtures. No dependency removal was supported by the audit.

The [Expo entry](../../deja-vu-app/index.ts) reaches [Daily](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/health/HealthPanel.tsx#L804). The [Swift reader](../../deja-vu-app/modules/workout-heart/ios/WorkoutHeartModule.swift) supplies linked samples via [WorkoutHeart](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-app/src/health/workouts.ts#L41). The [report route](https://github.com/FilipKoniuszewski/deja-vu/blob/dacb237/deja-vu-bff/src/private/report.ts#L23) consumes phone aggregates. Checked exact local-day pairing, missing and unchanged values, cutoff behavior, source dates and the simulated provider path. No defect was found in the exact-day arithmetic itself. The offline probes used synthetic inputs and mocked storage. Sensor completeness, end-to-end navigation on the phone, accessibility, actual writer behavior and athlete preference remain unverified. No live model calls or deployments were needed.
