# Product roadmap

See the [current app](../../README.md), [implemented data flow](../product/mvp-diagram.md) and [longer-term vision](../product/target-diagram.md).

## Morning report direction

Make the most useful historical observation easy to read on Daily. Keep workout and day counts distinct. Open dated evidence from Daily and keep detailed comparisons in Explore. Preserve a useful local summary when ratings or measurements are missing.

Use the [fictional target report](../product/morning-report.md) to review what each section adds to the visible measurements. Validate the layout, accessibility and latency [on iPhone](../product/iphone-checks.md) before choosing the final design.

## v8 milestone review

26 December 2026 · Implementation complete. Stable release pending.

- 471 app tests and 103 backend tests passed with both typechecks, Storybook and offline iOS export. At 320 px, fictional stories covered load gaps, calendar dates, morning ratings, replay and report history.
- In one fictional replay, all 30 mornings matched, 28 showed a training observation and 17 of those repeated a topic within five days. No checks failed or timed out. No paired difficulty contrast appeared in this fixture. Separate tests verified the low and missing HR cases.
- XCUITest on the Dev iPhone opened the previous full week and duplicate diagnostics and completed replay. Personal values, a live note and paired difficulty in a real report remain unverified.

The [current report flow](../product/mvp-diagram.md#current-daily-reports) separates selected statistics from generated prose. The phone compares recorded sessions, preserves the distinct days behind each sample, and can link a rated memory to a following check-in. Similar weeks add measured zone coverage, sport totals, consecutive training days and separately paired resting HR. See [evidence rules](../product/morning-report.md#current-evidence-rules).

Use [local replay](../product/mvp-diagram.md#local-comparison-coverage) to check which comparisons fit the three-second budget. Use [saved reports](../guide.md#local-report-history) to check how often Recovery adds a source date beyond Training. Review examples with the athlete before inferring usefulness. [Device checks](../product/iphone-checks.md#training-comparisons) remain open for sparse data, latency and large text.

## v7 milestone review

Scope closed through v7.5 on 19 December 2026. [Daily](../../deja-vu-app/src/recall/SimilarMornings.tsx) prepares a local ranking before requesting a new report. The initial result survives a failed or slow extra pass. A saved report keeps its original dates. Semantic recall can select a different experience from the closest physiological match.

- [Source tests](../../deja-vu-app/src/recall/__tests__/reportSources.test.js) check version-specific local dates. [Follow-up tests](../../deja-vu-app/src/recall/__tests__/followUps.test.js) cover the clock change, partial days, missing exact dates and late edits. [Ranking tests](../../deja-vu-app/src/recall/__tests__/dailyReport.test.js) cover cancellation, timeout and late results.
- Offline review reproduced a false positive with a simulated verifier. A day-three HRV claim borrowed the energy count. The [regression test](../../deja-vu-bff/src/private/__tests__/report.test.ts) checks metric, direction and denominator in short comparisons. Free-form claims still rely on semantic verification. Historical [prompt trials](../experiments/ai/openai-prompts.md) inform the checks but predate this format. No live model calls or new cost and latency measurements.
- 337 app tests and 51 BFF tests passed in Europe/Warsaw, along with both typechecks, Storybook and the iOS export. Fictional browser checks covered the report, separate time windows, Training and Recovery source sheets, history, Explore and narrower screens.
- [Open device checks](../product/iphone-checks.md#daily-and-navigation) include HealthKit timing, large text, VoiceOver and source navigation after relaunch. The earlier v6 device follow-up remains open.

## v6 milestone review

Scope closed on 19 December 2026 through v6.5. The release table tracks verification separately.

- The owner approved the redesigned Overview. A one-time iPhone paraphrase ranked the intended earlier note first in Qdrant and mini confirmed it. The temporary screen and endpoint were removed. The test used a transient query vector and stopped before report generation.
- The [paired fictional trials](../experiments/ai/paired-recall.md) support including one verified experience. Both enriched reports used the relevant prior day. Neither case establishes reliability across users. A planned swim did not establish a completed workout.
- Offline checks passed with 306 app tests and 45 BFF tests in Europe/Warsaw, both typechecks, Storybook and the iOS export. [Search regression](../../deja-vu-app/src/sync/__tests__/import.test.js) covers reordered candidates and a stale revision. Fictional browser checks covered Daily after skipping, an earlier day, returning from Trends and a saved report with its local summary after a failed update.
- [Device follow-up](../product/iphone-checks.md) includes HealthKit and accessibility checks, restoring today’s report, Useful filtering after relaunch, offline recovery and seeing a verified memory in a personal Daily report. Use disposable fictional records for deletion tests. No further personal trial is authorized.

## Release plan

This table is the agreed sequence for Deja Vu. Keep the version numbers and scope stable across sessions. Confirm changes to scope or order with Filip. Mark a release complete only after checking its criteria below and linking the verification evidence.

| Version | Scope | Status |
| --- | --- | --- |
| **v6.0** | First personal AI reports with optional note interpretation | Regeneration confirmed on iPhone · remaining checks below |
| **v6.1** | On-device report history and usefulness feedback | Implemented · relaunch and Useful filter checks open on iPhone |
| **v6.2** | Qdrant, embeddings and synchronization of approved historical experiences | v6.2.7 verified offline |
| **v6.3** | Semantic search and enrichment of AI report context | [One iPhone paraphrase verified](#v6-milestone-review) · integration in v6.5 |
| **v6.4** | Compare report quality with and without retrieval-augmented generation (RAG) | Paired check complete |
| **v6.5** | Connect verified day evidence to Daily AI reports | Integrated · iPhone check pending |
| **v7.0–7.2** | Verified sections, local candidates and one dated experience | Generated on iPhone |
| **v7.3–7.5** | Linked dates, longer follow-ups and automatic ranking | [Offline checks passed](#v7-milestone-review) · device checks open |
| **v8.0** | Local training comparisons: similar workouts and similar calendar weeks | Implemented · [flow](../product/mvp-diagram.md#v8--training-comparisons) · device checks open |
| **v8.1** | Distinct load windows, closest workouts and possible duplicate groups | Dev week and coverage screens verified |
| **v8.2** | [Paired difficulty](../product/morning-report.md#paired-evidence-and-personal-comparisons) with sparse or similar HR | Fictional tests passed |
| **v8.3** | All four morning ratings around earlier workouts | Verified in Storybook |
| **v8.4** | Local replay and saved report diagnostics | Dev replay and fictional history verified |
| **v8.5** | Milestone review and handoff | [Complete](#v8-milestone-review) |

### v6.0 · Private reports

Implement [optional personal AI reports](../adr/0019-private-ai-reports.md) on Filip's Mac before considering cloud hosting. Keep the current HTTP demo fictional. Once validated, the generated narrative takes the place of Training and The next morning. **View local summary** reveals the original text. Show counts, HRV controls and Explore only once.

Today's report card asks for the morning check-in first. Show the local summary once the athlete saves it or chooses **Skip and show the report**. With AI enabled, wait for the same choice before the first automatic request. Honor either choice on reopening Daily. A missing or unreadable entry does not count as a skip. Skip leaves today's ratings and note absent.

If today's check-in was first saved or edited after local noon, treat its current contents as later context only. Label the local time of the late save or edit and respect the separate note opt-in. Never infer how the athlete felt that morning from a later entry. Preserve the [morning cutoff](../adr/0003-morning-check-in-storage.md#rating-eligibility) for matching and historical comparisons.

Generate automatically once per local day. If the backend is unreachable, retry when the athlete next opens today's Daily on the same local date. Stop automatic attempts after success. Skip background retries and past dates. After a morning check-in changes, offer manual regeneration.

Configure limits in the BFF. Default to one automatic generation and up to four manual generations per local day, with a combined monthly budget of USD 5 for personal reports. Check the remaining budget before each provider request. An unreachable BFF consumes no generation quota. Prevent duplicate provider calls on retries. When a limit blocks generation, keep the local report available.

#### Implementation sequence

Follow this order within v6.0. Keep each step independently verifiable. Confirm scope or sequence changes with Filip.

| Step | Scope | Status and verification |
| --- | --- | --- |
| **v6.0.1** | ReportContextV2 with optional notes | Complete offline · [Contract tests](../../deja-vu-app/src/recall/__tests__/reportContextV2.test.js) cover consent, sessions, time boundaries and missing data. |
| **v6.0.2** | AI experiments with fictional notes | Complete · [Six live reports reviewed](../experiments/ai/note-trial.md#evidence-review). Three held for unsupported or ambiguous claims. |
| **v6.0.3** | SQLite, device pairing and HTTPS | Complete · [SQLite tests](../../deja-vu-bff/src/private/__tests__/store.test.ts) and [loopback HTTPS tests](../../deja-vu-bff/src/private/__tests__/server.test.ts) passed on Mac. [Mobile client tests](../../deja-vu-app/src/pairing/__tests__/client.test.js) and an exchange with the Mac listener passed. Filip confirmed iPhone pairing over trusted HTTPS. SQLite showed one device and no pending code. The iPhone retained the pairing in Keychain after an app restart. Filip confirmed that the iPhone reconnected after Wi-Fi was restored without pairing again. Filip confirmed both [negative checks](../guide.md#verify-pairing-on-an-iphone) on iPhone. The isolated test rejected untrusted TLS and cleared the test token and preview preference after revocation. The original pairing stayed intact. |
| **v6.0.4** | OpenAI endpoint, validation, limits and failure handling | Complete offline · [HTTPS route](../../deja-vu-bff/src/private/__tests__/server.test.ts), [limits](../../deja-vu-bff/src/private/__tests__/limits.test.ts), [usage and latency](../../deja-vu-bff/src/private/__tests__/generate.test.ts) and [report checks](../../deja-vu-bff/src/private/__tests__/report.test.ts) passed with fictional inputs and simulated Sol responses. Live generation is off by default. |
| **v6.0.5** | iPhone privacy settings | Complete · [Consent tests](../../deja-vu-app/src/pairing/__tests__/privacy.test.js), 273 app tests, 22 BFF tests, typechecks, Storybook and iOS export passed. Filip confirmed on iPhone that disabling reports clears note permission and enabling reports again leaves notes off. After a [full restart](../guide.md#ai-report-privacy-on-iphone), reports stayed on and notes stayed off in preview. No transfers. |
| **v6.0.6** | Morning Report integration | Complete offline · [Snapshot](../../deja-vu-app/src/recall/__tests__/dailySnapshot.test.js), [regeneration and cache](../../deja-vu-app/src/recall/__tests__/reportSession.test.js) and [mobile HTTPS](../../deja-vu-bff/src/private/__tests__/server.test.ts) verified with fictional data. 281 app and 22 BFF tests, both typechecks, Storybook and iOS export passed. Live mode off. |
| **v6.0.7** | First personal report tests | In progress · First personal report displayed on iPhone using [two-stage verification](../adr/0020-structured-report-verification.md) on 18 December 2026. |
| **v6.0.7a** | Sol Structured Outputs | [Strict today and history arrays](../../deja-vu-bff/src/private/structured.ts) verified with four fictional Sol reports. |
| **v6.0.7b** | Minimal TypeScript checks | [Offline tests](../../deja-vu-bff/src/private/__tests__/structured.test.ts) cover structure, explicit quantities and units. |
| **v6.0.7c** | Verifier Structured Outputs | Dynamic sentence IDs, strict verdicts and reason codes verified offline and in 20 fictional calls. |
| **v6.0.7d** | Compare small verifier models | [Fictional comparison](../experiments/ai/verification.md) complete. Select GPT-5.4 mini provisionally. |
| **v6.0.7e** | Connect both stages in the BFF | Complete offline · [HTTPS integration](../../deja-vu-bff/src/private/__tests__/server.test.ts) and [two-stage accounting](../../deja-vu-bff/src/private/__tests__/generate.test.ts) passed with simulated responses. |
| **v6.0.7f** | Filter failed sentences and verify personal display | Partial selection and [mobile response checks](../../deja-vu-app/src/recall/__tests__/reportSession.test.js) passed offline. On 18 December both models returned HTTP 200 with no recorded removals. The iPhone showed AI report and View local summary. Filip confirmed Include notes was on. Filip confirmed regeneration after editing. Three reports completed both provider stages without recorded removals. Still confirm opening the local disclosure on device. The separate notes switch was retired in v6.2.6. |

The [identity and revision plan](../adr/0018-sqlite-and-semantic-recall.md#identity-and-revisions) covers retries, edits and deletion for later synchronization. Qdrant is outside this release.

**Done when** an opted-in athlete can read a validated personal report on iPhone under the shared AI choice introduced in v6.2.6, reveal the original local summary, regenerate after a check-in edit and still see the local summary when generation fails.

### v6.1 · Local history and feedback

Keep report versions and feedback in SQLite on the iPhone. [Storage tests](../../deja-vu-app/src/history/__tests__/store.test.js) check reopening, version identity, feedback and deletion. [Session tests](../../deja-vu-app/src/recall/__tests__/reportSession.test.js) cover save failure without automatic retries. On 18 December a signed iOS simulator reopened two fictional versions with distinct votes and confirmed deletion. Follow the [device checklist](../product/iphone-checks.md#report-history) on iPhone. Reopen a previous date without regenerating the report. Bind feedback to the exact version shown.

Offer a separate, confirmed action to permanently delete all local AI report versions, feedback and linked evidence snapshots. Preserve the original check-ins, notes, workout feedback and HealthKit records. Re-enabling AI allows new reports and cannot restore deleted history.

Offer [optional feedback](../adr/0016-report-feedback.md) only for generated reports. Review accuracy independently of usefulness. Follow the [evaluation plan](report-feedback.md) before considering another writer or fine-tuning. We [closed the local sentence verification trials](../experiments/ai/sentence-verifiers.md) on 23 December 2026. GPT-5.4 mini remains in production.

**Done when** saved reports survive relaunch, a regenerated version stays distinct, Useful, Not useful and Dismiss work independently per version, and deletion removes the associated local evidence.

### v6.2 · Qdrant and synchronization

Track pending changes and indexed revisions in SQLite on the iPhone. Use a dedicated Deja Vu collection, separate from Triathlon Coach. Define synchronization consent and retention before indexing personal data. Support historical import, edits and deletion. Keep original records on the phone. Exclude AI reports from this index.

- **v6.2.1** · Design agreed on 19 December 2026 in [ADR 0021](../adr/0021-morning-note-embeddings.md). Reviewed check-in timestamps, local storage and the Triathlon Coach embedding client. No personal sync authorized.
- **v6.2.2** · Verified on 19 December 2026. The [Mac probe](../guide.md#check-qdrant-cloud-on-the-mac) wrote two synthetic vectors to an isolated Qdrant Cloud collection, retrieved the expected nearest match and removed the collection. Confirmed zero collections afterward. The probe is independent of model dimensions.
- **v6.2.3** · [Fictional benchmark](../experiments/ai/embeddings.md) completed 19 December 2026. Ollama `qwen3-embedding:0.6b` found 6/16 targets in the first three vs 13/16 for OpenAI `text-embedding-3-large`. Both confused opposites.
- **v6.2.3a** · [Larger local model comparison](../experiments/ai/embeddings-4b.md) completed 19 December 2026. On fresh cases raw 4B reached 14/16 in the first three, instructed 4B reached 15/16 and OpenAI reached 16/16. The instruction check was secondary.
- **v6.2.3b** · [Local semantic verification](../experiments/ai/semantic-verification.md) tested on 19 December 2026. A disposable cloud collection returned 12/16 targets in five candidates. Five verdicts and single choice returned false memories on 3/8 and 7/8 absent cases respectively. Neither passed.
- **v6.2.3c** · [GPT-5.4 mini comparison](../experiments/ai/semantic-mini.md) completed 19 December 2026 on the same fictional queries. Mini selected 12/16 with local instructed Qwen3 4B and 16/16 with OpenAI large. Both declined 8/8 controls. Selected [OpenAI embeddings and mini verification](../adr/0021-morning-note-embeddings.md). Validate on unseen cases before personal use. No personal transfers authorized.

The [persistent collection](../guide.md#check-qdrant-cloud-on-the-mac) was created and rechecked on 19 December 2026. Qdrant returned green, zero points, 3072 dimensions and cosine distance. Offline tests cover repeated setup and refusal to overwrite incompatible settings.

**v6.2.4** · [Local synchronization state](../adr/0018-sqlite-and-semantic-recall.md#identity-and-revisions) verified offline on 19 December 2026. [SQLite tests](../../deja-vu-app/src/sync/__tests__/store.test.js) cover v1 migration, reopening, eligibility, replacement, stale acknowledgements, withdrawal and independent deletion. Expo’s bundled SQLCipher compiled on Mac reopened an encrypted fictional database after migration with its vote and deletion intact. 290 app tests, typecheck and iOS export passed. Physical upgrade pending. No import or network dispatch.

**v6.2.5** · [Private import endpoint](../../deja-vu-bff/src/private/memory.ts) verified 19 December 2026. A disposable Qdrant collection held two fictional points after two identical batches, then zero after deletion. One OpenAI embedding call used 50 tokens ($0.00000650 estimated). Probe removed. Loopback HTTPS, 43 BFF tests and typecheck passed. Local manual import enabled after the fictional trial. Explicit on-device approval required.

[Phone import](../../deja-vu-app/src/sync/import.ts) verified with fictional notes through the HTTPS listener using simulated providers. Tests cover local counting, separate approval, retry, cancellation, revocation and cleanup. 297 app tests, typecheck, iOS export and Storybook build passed. All 11 panel states passed at 375 px in Chrome. Historical transfer confirmed on iPhone and Qdrant.

**v6.2.6** · One AI choice replaces the separate controls. [Synchronization](../../deja-vu-app/src/sync/device.ts) runs on consent changes, foreground and check-in mutations. 299 app tests, 43 BFF tests, typechecks, iOS export and eight privacy stories passed. Verify ongoing offline recovery in v6.2.7.

**v6.2.7** · [Offline regression](../../deja-vu-app/src/sync/__tests__/import.test.js) covers an edit during outage, reopening after lost acknowledgement, one write per revision, local reads and deletion after reconnect. 300 app tests and typecheck passed. Device outage not simulated.

**Done when** a repeated sync produces no duplicates, corrections and deletions propagate, and Daily and local history remain usable with Qdrant offline.

### v6.3 · Semantic recall

Retrieve relevant experiences from approved notes for the selected athlete and reference date. Keep semantic results separate from physiological matches and their denominators. Resolve source evidence locally. Generated prose cannot establish a historical fact.

**Done when** a fictional paraphrase retrieves the intended experience, later observations cannot affect matching, and missing results or an unavailable index leave the existing report path usable.

[Held-out check](../../deja-vu-bff/src/trial/embeddings/heldOut.ts) on 19 December 2026 selected both paraphrases ahead of opposite states and abstained on the absent experience. Four calls including setup cost $0.00291036. Search plus verification took 1.43–1.62 s. The temporary collection was removed. 301 app tests and 44 BFF tests passed.

### v6.4 · Evaluate RAG

Compare reports on the same held-out scenarios with retrieval enabled and disabled. Hold the model, writing instructions and base evidence fixed. Review factual support and usefulness separately. Record latency and cost.

**Done when** a reproducible comparison documents gains, regressions and the decision about whether to enable retrieval by default.

[Paired evaluation](../experiments/ai/paired-recall.md) on 19 December 2026 found more relevant history in both cases without unsupported claims. Enable optional recall with the shared AI choice.

### v6.5 · Optional recall in Daily

[Daily](../../deja-vu-app/src/recall/useDailyAI.ts) requests one verified experience after the report cache and consent checks. The local summary remains available. No new setting or native dependency. On 19 December 2026, 304 app tests, 45 BFF tests, both typechecks and iOS export passed. The loopback HTTPS test confirmed retrieval, verification and report delivery with simulated providers. The app tests cover fallback and cancellation. Personal report and physical offline checks remain pending.

## Open research

- Evaluate similarity thresholds, check-in weights, sparse sampling and [HRV hypotheses](../research/hrv-research-todo.md) against held-out dates. Account for [selection effects](../research/recovery-audit.md#negative-control).
- Check historical workout coverage and relative load thresholds. Current sport zones apply retrospectively. Consider versioning them.
- Longer training blocks, race preparation and comebacks remain ideas.
