# Deja Vu handoff · 26 December 2026

## Start here

- Follow the **local** [AGENTS.md](../../AGENTS.md). Discuss the project in Polish. Keep code, copy and docs in English.
- **v9 implemented locally · release pending** · [Milestone review](../plan/roadmap.md#v9-milestone-review). Stable remains on v8 from `5579a8e` (OTA `01a2b19`). Daily, weeks, workouts, report coverage and local replay were checked on Stable on 26 December. Plan a native build under the release guard after repository formatting.
- Similarity ties prefer more comparable terms before recency. Explore shows both workout ratings and both morning check-ins where available. Hide feedback recorded before workout completion or edited at or after the selected day. A dated memory can summarize multiple rated sessions.
- Recent reports measures Training topic variety separately from duplicate content. Only new explicit AI ratings get a local `votedAt` in the report metadata. Leave undated votes out of any future evaluation. No ranking by vote, training or data transfer.
- **v8 on Stable** · [Training comparisons](../../deja-vu-app/src/training) are local. The dated link in **Load · 7 days** opens Similar weeks when available. Tapping a [workout card](../../deja-vu-app/src/health/WorkoutCard.tsx) opens one sheet with the figures, check-in, similar workouts and heart rate zones. Filip chose this card from Storybook variants on 20 December. For earlier dates open Workout details first. No AI payload or HealthKit permission changes. Distance comes only from the workout total, so rides without it show no distance.
- Workout matching uses the previous 365 days, sport, duration, available power, pace or distance and same-day order. Show up to six. Weekly matching compares the last complete Monday–Sunday week with 50 disjoint earlier weeks by duration, sport mix and daily pattern. Show up to five. Later HRV, daily resting HR, energy and feedback never rank matches. Weekly deltas require three or more paired weekdays per metric. The heart rate sentence describes only the shown matches.
- Earlier build verified with fictional data in Storybook, including the workout sheet, expanding earlier workouts and weeks. Next check real HealthKit coverage, thresholds and latency on iPhone, and the check-in opened from inside the workout sheet. Keep releases manual. Released to stable through OTA on 21 December from `6f1615c` (update group `5c99ae08`). See the latest release above.
- **Open review items** (21 December) · Workouts are de-duplicated by UUID only, so one session saved by two apps counts twice in weeks and can match twice. A workout that crosses midnight into Monday makes its week incomplete. Feedback edited after the selected day is hidden from earlier workouts, because the cutoff uses `updatedAt`. Matching reads power statistics for every duration candidate. Decide before changing any of these.
- **Sentence verification** · [Local verifier trials closed](../experiments/ai/sentence-verifiers.md) on 23 December. Keep GPT-5.4 mini for report sentences. TypeScript computes the underlying statistics. We dropped the experimental rules for parsing prose. Personal training data needs separate consent.
- **Dev on iPhone** · Rebuilt and installed with Expo Updates. Dev skips the native update lookup at startup (`f63b30c`). Dev and stable have separate check-ins, pairing, consent and saved reports. Dev uses the Mac backend on port 3444 (`local.dejavu.memory.dev`, keys in the ignored `deja-vu-bff/.env`). Dev paired with it on 22 December. Its memory is on with an empty queue, so the Dev collection fills from the next note saved before noon. Moving an index from the old Mac listener now uploads every note again (`24f28e7`). Verify repeated manual report generation in Dev.
- **Production on Railway** · [ADR 0022](../adr/0022-railway-production-backend.md). Stable was rebuilt natively from `03dd4c1` and updated through OTA from `cab8404` (update `01a29f1`). It paired with Railway on 22 December. Railway logs showed memory, recall and a report succeeding. The old Mac production listener on 3443 is stopped. Oracle was abandoned. The Railway trial ends around 21 January 2027. Switch to the free plan and redeploy then.
- **Releases** · Push runs CI only. Backend Deploy (`railway-prod`) and Frontend Deploy are manual. The iOS release finishes on the paired Mac with `bun run ios:deploy <run ID>` at the requested commit. Keep answers and tool output short.
- After changing the report contract, deploy the backend before releasing the app. In Dev the backend restarts on file changes. An old process returns valid reports that the phone rejects with “Couldn’t verify an update.”

| Step     | Scope                                                                                                                              | Status                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **v7.0** | Sol drafts context, Recovery and Something familiar and selects a Training fact. Each sentence is verified within its own section. | Done · reports generated on iPhone                         |
| **v7.1** | Up to five mornings chosen by Explore join the Qdrant recall as candidates.                                                        | Done                                                       |
| **v7.2** | The phone adds the local date to the chosen morning.                                                                               | Done · Filip confirmed an update after the service restart |
| **v7.3** | Training and Recovery open grouped dates. Something familiar opens the selected day.                                               | Implemented                                                |
| **v7.4** | Optional 3- and 7-day comparisons with separate pair counts.                                                                       | Implemented · compact layout checked in Storybook          |
| **v7.5** | Automatic refinement before report generation.                                                                                     | Implemented · measure on iPhone                            |

## December 26 · v9 verification

- 482 app tests and 103 BFF tests passed, including the offline Training evidence matrix. Both typechecks, Storybook and offline iOS export passed. No live model trials or personal examples. In the fictional variety test, five reports with a known topic cover four combinations. Different wording alone adds no topic. A repeated multi-session memory counts even with a different date.
- Dev XCUITest on iPhone confirmed Daily load, Report coverage and expanded Explore from a historical day with AI and sync off. Feedback and sparse data were checked in Storybook at 320 px. Still check today's entry point, Feedback with large text and a new explicit rating on iPhone before relying on device coverage.

## December 26 · v8 milestone review

- [Training comparisons](../guide.md#training-comparisons) distinguish rolling points from the dated calendar week. Report coverage flags exact same-sport and time groups without merging IDs. Expanded matches show all four available morning ratings before and after each workout.
- [Paired difficulty](../product/morning-report.md#paired-evidence-and-personal-comparisons) can stand alone when HR is sparse or similar. Keep the denominator tied to comparable output. No change to matching, HealthKit permissions or AI fields.
- [Replay](../product/mvp-diagram.md#local-comparison-coverage) uses earlier workout ratings and a three-second local comparison budget per matched morning. No notes or AI. [Saved reports](../guide.md#local-report-history) distinguish local completion, timeouts and errors. Additional Recovery dates are a coverage measure only.
- 471 app tests and 103 BFF tests passed, both typechecks, Storybook and offline iOS export succeeded. XCUITest on the Dev iPhone verified the calendar week, duplicate diagnostics and local replay completion with AI and sync disabled. No personal values were evaluated. See [device checks](../product/iphone-checks.md#training-comparisons) for remaining scenarios, including real paired ratings and large text.

## December 25 · Training topics and HRV questions

- Railway and Stable OTA were released from `defabab` (update `01a2af5f`, group `5ada2ad9`). The phone displayed `01a2af5` after relaunch. Multiple releases share this prefix.
- The previous five days of saved comparison codes guide paired HR alternatives. XCUITest confirmed the new coverage path. Replay excludes notes and AI, so it cannot validate language interpretation.
- For an explicit HRV question about similar load the writer can send `loadHrv3` or `loadHrv7` through the existing search field. Local records determine eligibility and values. Both runs of 12 fictional Polish and English prompts selected the expected horizon or abstained. A live note through the complete pipeline on iPhone remains unverified.
- 461 app tests, 103 backend tests and both typechecks passed.

## December 25 · Deja Vu and local comparisons

- Stable native runtime `047cd22` preserves the bundle identifier and changes the display name to Deja Vu. OTA `60c7bec` (update `01a2af4`, group `04906943`) adds local workout profiles, paired effort ratings and consecutive-day comparisons. No new HealthKit authorization or external data fields.
- [Report coverage](../guide.md#training-comparisons) can replay the previous 30 calendar mornings without invoking AI or storing reports. Distinguish exact duplicates from recurring topics. It uses today's available records and omits the personal check-in and AI paths. Do not equate coverage with helpfulness.
- 454 app tests and typecheck passed. XCUITest confirmed the native display label, OTA, local replay, HR thirds, recorded zone time and cycling power spread on the paired iPhone. The app has no within-session pace series in this workflow. Continue checking sparse HR and power coverage and large text on device.

## December 25 · Earlier report changes

- Stable backend `d538fd3`, iOS OTA `3d11e1b` (update `01a2ae2`, group `071c5326`, unchanged runtime). See [current data flow](../product/mvp-diagram.md#current-daily-reports) and [evidence rules](../product/morning-report.md#current-evidence-rules).
- Keep measured averages separate from intent. The current Training schema permits an ID only. Subsequent comparisons, paired source dates, weekly profiles and additional check-ins stay local. The three-second enrichment deadline can leave the verified draft unchanged.
- Regression checks covered 444 app tests and 103 backend tests, including 36 combinations of HR group, estimation, metric and response count. [Eight fictional model trials](../experiments/ai/training-grounding.md) passed after clarifying how to handle numbers from notes. XCUITest confirmed the initial OTA `01a2ae1`, a regenerated report with all three optional sections, a paired Training comparison, weekly streaks and paired resting HR. Sparse weeks exposed an all-or-nothing display gate. XCUITest confirmed the fix on OTA `01a2ae2` with the full match count, capped list, scored coverage, observed Z4–5 share and no incomplete weekly totals. Check large text and latency before closing v8.

## Interface

Filip chose each layout from Storybook variants on 19 December. Keep these as the starting point. JavaScript changes need only a reload of the signed SQLCipher development build.

1. **Today’s report** · [DailySummary](../../deja-vu-app/src/recall/DailySummary.tsx) shows the sections on a rail from the shared [StoryStep](../../deja-vu-app/src/StoryStep.tsx). The local summary uses the same rail and ends with an HRV step. Explore follows the report, then equal tiles from [ReportTools](../../deja-vu-app/src/recall/ReportTools.tsx): Check-in, Local and Update. Update disappears while the report matches the current data. Filip asked to keep that. While the first report of the day is written, Today comes from the check-in and Looking back pulses. A report saved earlier today appears before mornings are compared. [heldReport](../../deja-vu-app/src/recall/heldReport.ts) holds these rules.
2. **Feedback** · “Was this useful?” offers Useful, Not useful and Dismiss. A vote shows “Thanks, noted” for two seconds and leaves. Dismiss leaves at once. Keep Dismiss.
3. **Earlier days** · [DayStory](../../deja-vu-app/src/health/DayStory.tsx) uses the same card with a blue edge. [dayText](../../deja-vu-app/src/health/dayText.ts) writes Morning, Training and Next morning on the phone from recorded values, without AI. Unrated workouts ask in place. Workout and Ratings tiles open details.
4. **First launch** · Read health data is the single primary action above an optional check-in.
5. **Today before a check-in** · The card asks **How did you wake up?** and shows nothing else until a saved check-in or **Skip and show the report**.
6. **Trends** starts on the selected Daily date and keeps its own selection. Returning to Daily preserves the original day.

## Still to check on iPhone

- Equal toolbar tiles after the report loads, the timeline nodes with larger text, a day with two workouts and rating a workout from a face.
- The [Daily checklist](../product/iphone-checks.md#daily-and-navigation), HealthKit, accessibility, today’s saved report after relaunch, [history](../product/iphone-checks.md#report-history), Useful filtering, offline recovery and a recalled day in Daily.
- Do not delete personal history or disconnect the phone for testing. Do not start paid calls without fresh approval.

337 app tests, 51 BFF tests and both typechecks passed on 19 December. The browser checks used fictional data.

## How it works

The product question is “Have I felt like this before? What did I do, and how did it go?” Favor a concrete past experience over repeating measurements. See [context](context.md) and the [target report](../product/morning-report.md) when needed. Keep Daily easy to scan. Explore holds technical detail and source dates.

- **v6.0–6.1** · GPT-6.2 Sol writes the report. GPT-5.4 mini checks sentences against the same evidence. The app keeps a local summary available. [SQLCipher history](../../deja-vu-app/src/history/store.ts) stores versions and per-version votes. Useful retains a limited snapshot. Not useful and Dismiss discard it. Deleting reports leaves original check-ins, workout feedback, HealthKit and vectors intact. Original notes stay in SecureStore.
- **v6.2** · The owner-requested one-time import completed with six distinct normalized 3072-dimensional vectors and revision-only payloads. Do not repeat the import. Entries saved or edited after local noon remain ineligible for morning matching. [Sync](../../deja-vu-app/src/sync/device.ts) runs on foreground, consent changes and check-in changes.
- **v6.3–6.5** · [Semantic retrieval](../../deja-vu-app/src/sync/recall.ts) reuses the current indexed OpenAI text-embedding-3-large vector. Qdrant searches up to 700 eligible earlier revisions. Mini verifies up to five original notes. [Day context](../../deja-vu-app/src/recall/recallDay.ts) adds readings, workouts, feedback and eligible next-morning ratings only after selection. One verified experience can enrich Daily. Missing data, abstention or a 10-second recall timeout leave the base report path available. Personal end-to-end recall remains unconfirmed.
- **AI context today** · The writer receives this morning’s evidence, one training group, next-morning HRV and ratings, optional aggregate changes at 3 and 7 days, the previous seven days of load, up to five mornings from Explore and at most one Qdrant memory. Other notes from matched days reach the BFF as background and are not forwarded to the models. See the [approved scope](../adr/0019-private-ai-reports.md#consent-and-scope).
- **Similar mornings** uses physiological matching and optional ratings. Semantic recall is separate and never changes group counts. Keep later outcomes out of ranking. Hybrid ranking and embedding the entire day were not approved.

## Runtime and authorization

- [Settings → Railway connection (Mac connection in Dev) → AI privacy → Share data with AI](../guide.md#ai-report-privacy-on-iphone) is the single switch. Turning sharing off queues vector removal. Do not assume the current switch state. Leave it under Filip’s control.
- Metro uses port 8081. Dev uses the Mac listener on 3444. Production pairs through `~/.local/share/dejavu-railway/pair.command`. The paired routes are POST /v1/memory, /v1/recall and /v1/reports. Recheck live state before relying on it. [Setup](../guide.md#private-bff-pairing-on-the-mac). Preserve pairing, Keychain and ignored environment files. Keep provider keys server-side.
- Railway production uses the default limits of one automatic and four manual reports a day and `REPORT_MONTHLY_USD=5`. Dev keeps both daily limits `unlimited` in `deja-vu-bff/.env` with a USD 1 monthly budget. Client deduplication still applies. Dev offers Generate or Update after a limit or a successful report.
- No standing authorization for agent-initiated personal trials, paid experiments, exports or training. Never regenerate just to verify the UI. See [report privacy](../adr/0019-private-ai-reports.md) and [semantic recall](../adr/0021-morning-note-embeddings.md).
