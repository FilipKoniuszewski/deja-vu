# Déjà Vu handoff · 19 December 2026

## Start here

- Follow the **local** [AGENTS.md](../../AGENTS.md). Discuss the project in Polish. Keep code, copy and docs in English.
- Filip closed the v6 scope through v6.5. See the [milestone review](../plan/roadmap.md#v6-milestone-review) for checks and limitations. The owner likes the current Overview. Keep it as the starting point.
- Next discuss the [v7 proposal](../plan/master-plan.md#versions) with Filip. The proposed sections are context, Training, Recovery and Something familiar. The scope, order and any expansion of data sent to AI need agreement.
- Trends starts on the selected Daily date and keeps its own selection. Returning to Daily preserves the original day. The fictional browser regression covers selection and reopening Trends.

## Latest changes to check on iPhone

The signed SQLCipher development build was rebuilt and installed on Filip's iPhone on 19 December with the new icon. JavaScript changes since then need only a reload.

1. **Overview redesign (variant B)** · Chosen in Storybook from twelve concepts.
   - Compact header: Daily/Trends segment next to the title, week arrows at both ends of the day strip, and the calendar opens from the day title.
   - One vitals strip for sleep, HRV and resting HR. Tapping it shows the previous 28-day averages and sleeping HR. Load is one line.
   - **Today** · The report card asks **How did you wake up?** first and shows nothing else until a saved check-in or **Skip and show the report**. This replaces the earlier “show the local summary immediately” rule at Filip’s request. The report then leads with “You’ve been here before” and the count. A line below offers **Edit** or **Check in now**. A subtle chevron collapses the report until restart. Today’s workouts follow.
   - **Earlier days** · A story: Morning (chips and note, save time) → Training (workout cards) → Next morning (HRV and feeling rested with changes, only from a check-in saved before noon) → **Find mornings like this one**.
   - Unrated workouts ask **How did it feel?** with three faces. A face opens the existing form with that satisfaction chosen. **Skip** stays.
   - Code: [HealthPanel](../../deja-vu-app/src/health/HealthPanel.tsx), [DayStory](../../deja-vu-app/src/health/DayStory.tsx), [MorningReportCard](../../deja-vu-app/src/recall/SimilarMornings.tsx), and [useMorningCheckIn](../../deja-vu-app/src/checkin/MorningCheckIn.tsx), which now owns check-in state for both views.
2. **Zone bar** · [Load records](../../deja-vu-app/src/health/workouts.ts) keep time in Z1–Z5 for scored workouts. Earlier days reuse the cached seven-day load reads. Today’s workouts are read on demand. No bar without zones or sufficient HR coverage.
3. **Brand** · The Pulse loop mark replaces the old D in the header and as the app icon. The Lap alternative sits beside it in [assets/brand](../../deja-vu-app/assets/brand). To switch, change the two paths in `App.tsx` and `app.json` and copy the icon into the ignored iOS app icon set or run prebuild.

The iPhone paraphrase test confirmed first-place retrieval and verification for one earlier note. The temporary probe is gone. It did not exercise the ordinary indexed reference or Sol in Daily. Do not repeat it or start paid calls without fresh approval.

Physical follow-up covers the [Daily checklist](../product/iphone-checks.md#daily-and-navigation), HealthKit, accessibility, the sparkle and local summary, today's saved report after relaunch, [history](../product/iphone-checks.md#report-history), Useful filtering, offline recovery and a recalled day in Daily. Do not delete personal history or disconnect the phone for testing.

## How it works

The product question is “Have I felt like this before? What did I do, and how did it go?” Favor a concrete past experience over repeating measurements. See [context](context.md) and the [target report](../product/morning-report.md) when needed. Keep Daily easy to scan. Explore holds technical detail and source dates.

- **v6.0–6.1** · GPT-6.2 Sol writes the report. GPT-5.4 mini checks sentences against the same evidence. The app keeps a local summary available. [SQLCipher history](../../deja-vu-app/src/history/store.ts) stores versions and per-version votes. Useful retains a limited snapshot. Not useful and Dismiss discard it. Deleting reports leaves original check-ins, workout feedback, HealthKit and vectors intact. Original notes stay in SecureStore. A future fine-tuned local sentence verifier is an idea only.
- **v6.2** · The owner-requested one-time import completed with six distinct normalized 3072-dimensional vectors and revision-only payloads. Do not repeat the import. Entries saved or edited after local noon remain ineligible for morning matching. [Sync](../../deja-vu-app/src/sync/device.ts) runs on foreground, consent changes and check-in changes.
- **v6.3–6.5** · [Semantic retrieval](../../deja-vu-app/src/sync/recall.ts) reuses the current indexed OpenAI text-embedding-3-large vector. Qdrant searches up to 700 eligible earlier revisions. Mini verifies up to five original notes. [Day context](../../deja-vu-app/src/recall/recallDay.ts) adds readings, workouts, feedback and eligible next-morning ratings only after selection. One verified experience can enrich Daily. Missing data, abstention or a 10-second recall timeout leave the base report path available. Personal end-to-end recall remains unconfirmed.
- **AI context today** · The writer receives the similar-morning count, one training group, next-morning HRV and ratings, the previous seven days of load, dated days behind those statistics that carry notes, and at most one Qdrant memory. It does not receive the **Something familiar** list chosen by `memories()` in Explore.
- **Similar mornings** uses physiological matching and optional ratings. Semantic recall is separate and never changes group counts. Keep later outcomes out of ranking. Hybrid ranking and embedding the entire day were not approved.

## Runtime and authorization

- [Settings → Mac connection → AI privacy → Share data with AI](../../README.md#ai-report-privacy-on-iphone) is the single switch. Turning sharing off queues vector removal. Do not assume the current switch state. Leave it under Filip’s control.
- Metro uses port 8081. The Mac private HTTPS listener last ran on 3443. The paired routes are POST /v1/memory, /v1/recall and /v1/reports. Recheck live state before relying on it. [Setup](../../README.md#private-bff-pairing-on-the-mac). Preserve pairing, Keychain and ignored environment files. Keep provider keys server-side.
- No standing authorization for agent-initiated personal trials, paid experiments, exports or training. Never regenerate just to verify the UI. See [report privacy](../adr/0019-private-ai-reports.md) and [semantic recall](../adr/0021-morning-note-embeddings.md).
