# Déjà Vu handoff · 19 December 2026

## Start here

- Follow the **local** [AGENTS.md](../../AGENTS.md). Discuss the project in Polish. Keep code, copy and docs in English.
- All work through the sparkle icon, diagram updates and dead code cleanup is committed and pushed to `origin/main`.
- The [agreed roadmap](../plan/roadmap.md#release-plan) reaches **v6.5**. No v6.6–v7.0 sequence was agreed. No new feature is queued. Follow Filip’s next request. If asked what comes next, recommend checking the existing flow on iPhone first.

## Latest changes to check on iPhone

1. **Daily report restoration** · `d0cf2cc`. Previously a completed-attempt marker survived restart while the narrative cache disappeared. With sharing enabled and a completed attempt today, [reportSession](../../deja-vu-app/src/recall/reportSession.ts) now reads the latest surviving version for that local day from encrypted history. It shows the save time because measurements or notes may have changed. Reopening should cost nothing. **Update AI report** explicitly requests a new version. Check reopening after relaunch and after an edit without generating another report.
2. **Overview** · `b5ba378`. Weekly load and points now outrank the smaller coverage and estimate text. Morning report separates today from **Looking back** and puts supporting counts below. The detailed HRV chart moved to **Explore similar mornings → What happened next? → Explore comparisons → By load** at one day. It compares next-morning HRV with prior 28-day averages when coverage permits, otherwise changes in ms. Three- and seven-day views retain their own comparisons.
3. **Local polish** · The AI text badge became a small orange sparkle icon with VoiceOver label “AI-generated report” only when an AI narrative is visible. PNG conversion and diff check passed. Visual confirmation pending. Reload JavaScript in the existing signed SQLCipher development build. No native rebuild needed for these changes.

Before the icon change, 305 app tests, 45 BFF tests, typechecks, iOS export, Storybook build and focused browser checks passed. Physical checks still open include the [history checklist](../product/iphone-checks.md#report-history), Useful filtering after relaunch, offline recovery and a verified recalled day in Daily. Do not delete personal history or disconnect the phone for testing.

## How it works

The product question is “Have I felt like this before? What did I do, and how did it go?” Favor a concrete past experience over repeating measurements. See [context](context.md) and the [target report](../product/morning-report.md) when needed. Keep Daily easy to scan. Explore holds technical detail and source dates.

- **v6.0–6.1** · GPT-6.2 Sol writes the report. GPT-5.4 mini checks sentences against the same evidence. The app keeps a local summary available. [SQLCipher history](../../deja-vu-app/src/history/store.ts) stores versions and per-version votes. Useful retains a limited snapshot. Not useful and Dismiss discard it. Deleting reports leaves original check-ins, workout feedback, HealthKit and vectors intact. Original notes stay in SecureStore. A future fine-tuned local sentence verifier is an idea only. No local embedding model, LM Studio or training pipeline is required.
- **v6.2** · The owner-requested one-time import completed. The phone acknowledged six notes, zero pending. Qdrant returned six distinct normalized 3072-dimensional vectors with revision-only payloads. These are historical observations, not live counts. Do not repeat the import. The one-time historical exception includes late saves through 18 December. Entries saved or edited after local noon remain ineligible for morning matching. [Sync](../../deja-vu-app/src/sync/device.ts) runs on foreground, consent changes and check-in changes. Offline retries and lost acknowledgements passed regression tests.
- **v6.3–6.5** · [Semantic retrieval](../../deja-vu-app/src/sync/recall.ts) reuses the current indexed OpenAI text-embedding-3-large vector. Qdrant searches up to 700 eligible earlier revisions. Mini verifies up to five original notes. [Day context](../../deja-vu-app/src/recall/recallDay.ts) adds readings, workouts, feedback and eligible next-morning ratings only after selection. One verified experience can enrich Daily. Missing data, abstention or a 10-second recall timeout leave the base report path available. [Paired evaluation](../experiments/ai/paired-recall.md) covered two positive cases and one absent control. Personal end-to-end recall remains unconfirmed.
- **Similar mornings** uses physiological matching and optional ratings. **Something familiar** selects local cards from those matches. Semantic recall is separate and never changes group counts. Keep later outcomes out of ranking. Hybrid ranking and embedding the entire day were not approved.

## Runtime and authorization

- [Settings → Mac connection → AI privacy → Share data with AI](../../README.md#ai-report-privacy-on-iphone) is the single switch. No separate Semantic memory panel. Turning sharing off queues vector removal. The one-time import granted no ongoing permission. Filip later reported generating reports, so do not assume the current switch state. Leave it under his control.
- Metro used port 8081. The Mac private HTTPS listener last ran on 3443 with reports and memory enabled on both sides. The paired routes are POST /v1/memory, /v1/recall and /v1/reports. Recheck live state before relying on it. [Setup](../../README.md#private-bff-pairing-on-the-mac). Preserve pairing, Keychain and ignored environment files. Keep provider keys server-side.
- No standing authorization for agent-initiated personal trials, paid experiments, exports or training. Never regenerate just to verify the UI. See [report privacy](../adr/0019-private-ai-reports.md) and [semantic recall](../adr/0021-morning-note-embeddings.md).
