# Deja Vu handoff · 27 December 2026

## Start here

Follow [AGENTS.md](../../AGENTS.md). Discuss the project in Polish. Write code, UI, documentation and commits in English. See the [product context](context.md) and [roadmap](../plan/roadmap.md) before choosing new scope.

- **Stable iPhone** · v9 and the navigation fixes shipped on 26 December in the [native release](https://github.com/FilipKoniuszewski/deja-vu/actions/runs/51947789206) from `4677e14`. Installation and the production channel check passed. The Settings footer showed **Deja Vu · Built-in**. The native runtime and GitHub variable `IOS_NATIVE_SHA` matched the full commit. No pending v9 rebuild.
- **Production backend** · The latest successful [Railway deployment](https://github.com/FilipKoniuszewski/deja-vu/actions/runs/52083759713) in GitHub Actions was `fe2daae`. [ADR 0022](../adr/0022-railway-production-backend.md) covers production hosting. Recheck the Railway plan before the expected trial end around 21 January 2027.
- **Dev** · The iPhone development client uses Metro and the Mac backend. Dev and Stable have separate pairing, consent, check-ins and saved reports. Moving an index from the old Mac listener can upload every note again (`24f28e7`). Never infer the current consent or queue state from a previous session.
- **Next** · Review the [remaining device checks](#still-to-check-on-iphone) with Filip before choosing the next product stage. [v10](../plan/master-plan.md#versions) is a proposal. Personalization remains deferred. Do not treat historical likes as reviewed examples.

## Release verification

- At `4677e14`, 500 app tests, typecheck, Storybook, offline iOS export, Frontend CI and Chromatic passed. Fictional screens at 320, 393 and 430 px kept the tabs centered after scrolling and switching pages. The [v9 review](../plan/roadmap.md#v9-milestone-review) distinguishes these checks from the earlier backend suite.
- On the 393 × 852 pt Dev iPhone, the native safe area moved the header down 59 pt. The tabs stayed at y=80 and Settings at y=75 through scrolling and tab changes. A vertical edge drag kept the current screen, a cancelled swipe stayed on the subpage and a completed swipe returned one level at a time.
- The shorter Stable check confirmed the built-in release, the same header positions and the Settings back control at y=69. Full gesture tests ran on Dev. No new live AI trial was run.
- React Native warns that its built-in `SafeAreaView` is deprecated. It works in this release. Review its replacement before upgrading React Native. Avoid using a startup status bar height as a safe-area inset. It returned zero on the paired phone.

## Matching and report review

- Similarity ties prefer more comparable terms before recency. Explore shows both workout ratings and both morning check-ins where available. Hide feedback recorded before workout completion or edited at or after the selected day. A dated memory can summarize multiple rated sessions.
- The **Recent reports** section measures Training topic variety separately from duplicate content. Only new explicit AI ratings get a local `votedAt` in the report metadata. Leave undated votes out of any future evaluation. Votes stay on the phone and do not influence ranking or model training.
- **Training comparisons** · [Matching](../../deja-vu-app/src/training) runs locally. The dated link in **Load · 7 days** opens Similar weeks when available. Tapping a [workout card](../../deja-vu-app/src/health/WorkoutCard.tsx) opens one sheet with the figures, check-in, similar workouts and heart rate zones. Filip chose this card from Storybook variants on 20 December. For earlier dates open Workout details first. No AI payload or HealthKit permission changes. Distance comes only from the workout total, so rides without it show no distance.
- Workout matching uses the previous 365 days, sport, duration, available power, pace or distance and same-day order. Show up to six. Weekly matching compares the last complete Monday–Sunday week with 50 disjoint earlier weeks by duration, sport mix and daily pattern. Show up to five. Later HRV, daily resting HR, energy and feedback never rank matches. Weekly deltas require three or more paired weekdays per metric. The heart rate sentence describes only the shown matches.
- **Open review items** (21 December) · Workouts are de-duplicated by UUID only, so one session saved by two apps counts twice in weeks and can match twice. A workout that crosses midnight into Monday makes its week incomplete. Feedback edited after the selected day is hidden from earlier workouts, because the cutoff uses `updatedAt`. Matching reads power statistics for every duration candidate. Decide before changing any of these.
- **Sentence verification** · [Local verifier trials closed](../experiments/ai/sentence-verifiers.md) on 23 December. Keep GPT-5.4 mini for report sentences. TypeScript computes the underlying statistics. We dropped the experimental rules for parsing prose. Personal training data needs separate consent.
- For an explicit HRV question about similar load the writer can send `loadHrv3` or `loadHrv7` through the existing search field. Local records determine eligibility and values. Both runs of 12 fictional Polish and English prompts selected the expected horizon or abstained. A live note through the complete pipeline on iPhone remains unverified.
- [Report coverage](../guide.md#training-comparisons) can replay the previous 30 calendar mornings without invoking AI or storing reports. Distinguish exact duplicates from recurring topics. It uses today's available records and omits the personal check-in and AI paths. Do not equate coverage with helpfulness.
- Keep measured averages separate from intent. The current Training schema permits an ID only. Subsequent comparisons, paired source dates, weekly profiles and additional check-ins stay local. The three-second enrichment deadline can leave the verified draft unchanged.

For earlier verification results see the [milestone reviews](../plan/roadmap.md#v8-milestone-review) and the [previous handoff](https://github.com/FilipKoniuszewski/deja-vu/blob/4677e14/doc/agent/current-state.md).

## Interface

The [floating header](../../deja-vu-app/src/navigation/FloatingHeader.tsx) keeps Daily and Trends centered across the screen. The logo fades on scroll. The tabs and gear stay pinned. [Settings](../../deja-vu-app/src/settings/Settings.tsx) and its sections open from the right. The outgoing Daily page stays visible during a tab transition and stops requesting AI generation.

1. **Today’s report** · [DailySummary](../../deja-vu-app/src/recall/DailySummary.tsx) shows the sections on a rail from the shared [StoryStep](../../deja-vu-app/src/StoryStep.tsx). The local summary uses the same rail and ends with an HRV step. Explore follows the report, then equal tiles from [ReportTools](../../deja-vu-app/src/recall/ReportTools.tsx): Check-in, Local and Update. Update disappears while the report matches the current data. Filip asked to keep that. While the first report of the day is written, Today comes from the check-in and Looking back pulses. A report saved earlier today appears before mornings are compared. [heldReport](../../deja-vu-app/src/recall/heldReport.ts) holds these rules.
2. **Feedback** · “Was this useful?” offers Useful, Not useful and Dismiss. A vote shows “Thanks, noted” for two seconds and leaves. Dismiss leaves at once. Keep Dismiss.
3. **Earlier days** · [DayStory](../../deja-vu-app/src/health/DayStory.tsx) uses the same card with a blue edge. [dayText](../../deja-vu-app/src/health/dayText.ts) writes Morning, Training and Next morning on the phone from recorded values, without AI. Unrated workouts ask in place. Workout and Ratings tiles open details.
4. **First launch** · Read health data is the single primary action above an optional check-in.
5. **Today before a check-in** · The card asks **How did you wake up?** and shows nothing else until a saved check-in or **Skip and show the report**.
6. **Trends** starts on the selected Daily date and keeps its own selection. Returning to Daily preserves the original day.

## Still to check on iPhone

- On Dev, check Explore from today, Feedback at large text sizes, VoiceOver and Reduce Motion. Verify the workout sheet check-in, two-workout days, paired difficulty with sparse HR and the latency of automatic refinement.
- Use fictional data for a new explicit report vote, persistence after relaunch and Useful filtering. Check an older undated vote separately. Keep real ratings under the owner's control.
- Follow the [iPhone checklist](../product/iphone-checks.md) for missing data, offline recovery and saved reports. Agent-initiated live recall and report trials need explicit authorization. Never delete personal history or disconnect the phone for testing.

## How it works

The product question is “Have I felt like this before? What did I do, and how did it go?” Favor a concrete past experience over repeating measurements. See [context](context.md) and the [target report](../product/morning-report.md) when needed. Keep Daily easy to scan. Explore holds technical detail and source dates.

- **v6.0–6.1** · GPT-6.2 Sol writes the report. GPT-5.4 mini checks sentences against the same evidence. The app keeps a local summary available. [SQLCipher history](../../deja-vu-app/src/history/store.ts) stores versions and per-version votes. Useful retains a limited snapshot. Not useful and Dismiss discard it. Deleting reports leaves original check-ins, workout feedback, HealthKit and vectors intact. Original notes stay in SecureStore.
- **v6.2** · The owner-requested one-time import completed with six distinct normalized 3072-dimensional vectors and revision-only payloads. Do not repeat the import. Entries saved or edited after local noon remain ineligible for morning matching. [Sync](../../deja-vu-app/src/sync/device.ts) runs on foreground, consent changes and check-in changes.
- **v6.3–6.5** · [Semantic retrieval](../../deja-vu-app/src/sync/recall.ts) reuses the current indexed OpenAI text-embedding-3-large vector. Qdrant searches up to 700 eligible earlier revisions. Mini verifies up to five original notes. [Day context](../../deja-vu-app/src/recall/recallDay.ts) adds readings, workouts, feedback and eligible next-morning ratings only after selection. One verified experience can enrich Daily. Missing data, abstention or a 10-second recall timeout leave the base report path available. Personal end-to-end recall remains unconfirmed.
- **AI context today** · The writer receives this morning’s evidence, one training group, next-morning HRV and ratings, optional aggregate changes at 3 and 7 days, the previous seven days of load, up to five mornings from Explore and at most one Qdrant memory. Other notes from matched days reach the BFF as background and are not forwarded to the models. See the [approved scope](../adr/0019-private-ai-reports.md#consent-and-scope).
- **Similar mornings** uses physiological matching and optional ratings. Semantic recall is separate and never changes group counts. Keep later outcomes out of ranking. Hybrid ranking and embedding the entire day were not approved.

## Runtime and authorization

- **Releases** · A push runs CI. After a verified app stage, dispatch Frontend Deploy for the app commit on main under the [standing approval](../../AGENTS.md#finishing-a-stage). Finish the iOS release on the paired Mac with `bun run ios:deploy <run ID>` in a clean app checkout at the requested commit. Backend Deploy (`railway-prod`) requires separate approval.
- After changing the report contract, deploy the backend before releasing the app. In Dev the backend restarts on file changes. An old process returns valid reports that the phone rejects with “Couldn’t verify an update.”
- [Settings → Railway connection (Mac connection in Dev) → AI privacy → Share data with AI](../guide.md#ai-report-privacy-on-iphone) is the single switch. Turning sharing off queues vector removal. Do not assume the current switch state. Leave it under Filip’s control.
- Metro uses port 8081. Dev uses the Mac listener on 3444. Production pairs through `~/.local/share/dejavu-railway/pair.command`. The paired routes are POST /v1/memory, /v1/recall and /v1/reports. Recheck live state before relying on it. [Setup](../guide.md#private-bff-pairing-on-the-mac). Preserve pairing, Keychain and ignored environment files. Keep provider keys server-side.
- Railway production uses the default limits of one automatic and four manual reports a day and `REPORT_MONTHLY_USD=5`. Dev keeps both daily limits `unlimited` in `deja-vu-bff/.env` with a USD 1 monthly budget. Client deduplication still applies. Dev offers Generate or Update after a limit or a successful report.
- No standing authorization for agent-initiated personal trials, paid experiments, exports or training. Never regenerate just to verify the UI. See [report privacy](../adr/0019-private-ai-reports.md) and [semantic recall](../adr/0021-morning-note-embeddings.md).
