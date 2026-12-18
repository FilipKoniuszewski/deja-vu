# Product roadmap

See the [current app](../../README.md), [implemented data flow](../product/mvp-diagram.md) and [longer-term vision](../product/target-diagram.md).

## Now · v5.4 · Morning Report

Make the most useful historical observation easy to read on Daily. Keep workout and day counts distinct. Keep dates and individual sessions in Explore. Preserve a useful local summary when ratings or measurements are missing.

Compare a compact two-paragraph preview with the existing local report. Validate the layout, accessibility and latency [on iPhone](../product/iphone-checks.md) before choosing the final design.

## Release plan

This table is the agreed sequence for Déjà Vu. Keep the version numbers and scope stable across sessions. Confirm changes to scope or order with Filip. Mark a release complete only after checking its criteria below and linking the verification evidence.

| Version | Scope | Status |
| --- | --- | --- |
| **v6.0** | First personal AI reports with optional note interpretation | In progress |
| **v6.1** | On-device report history and usefulness feedback | Planned |
| **v6.2** | Qdrant, embeddings and synchronization of approved historical experiences | Planned |
| **v6.3** | Semantic search and enrichment of AI report context | Planned |
| **v6.4** | Compare report quality with and without retrieval-augmented generation (RAG) | Planned |

### v6.0 · Private reports

Implement [optional personal AI reports](../adr/0019-private-ai-reports.md) on Filip's Mac before considering cloud hosting. Keep the current HTTP demo fictional. Once validated, the generated narrative takes the place of Training and The next morning. **View local summary** reveals the original text. Show counts, HRV controls and Explore only once.

Show the local summary immediately. With AI enabled, wait for today's saved morning check-in or an explicit **Skip for today** before the first automatic request. Honor either choice on reopening Daily. A missing or unreadable entry does not count as a skip. Skip leaves today's ratings and note absent.

If today's check-in was first saved or edited after local noon, treat its current contents as later context only. Label the local time of the late save or edit and respect the separate note opt-in. Never infer how the athlete felt that morning from a later entry. Preserve the [morning cutoff](../adr/0003-morning-check-in-storage.md#rating-eligibility) for matching and historical comparisons.

Generate automatically once per local day. If the backend is unreachable, retry when the athlete next opens today's Daily on the same local date. Stop automatic attempts after success. Skip background retries and past dates. After a morning check-in changes, offer manual regeneration.

Configure limits in the BFF. Default to one automatic generation and up to four manual generations per local day, with a combined monthly budget of USD 5 for personal reports. Check the remaining budget before each provider request. An unreachable BFF consumes no generation quota. Prevent duplicate provider calls on retries. When a limit blocks generation, keep the local report available.

#### Implementation sequence

Follow this order within v6.0. Keep each step independently verifiable. Confirm scope or sequence changes with Filip.

| Step | Scope | Status and verification |
| --- | --- | --- |
| **v6.0.1** | ReportContextV2 with optional notes | Complete offline · [Contract tests](../../deja-vu-app/src/recall/__tests__/reportContextV2.test.js) cover consent, sessions, time boundaries and missing data. |
| **v6.0.2** | AI experiments with fictional notes | Complete · [Six live reports reviewed](../experiments/ai/note-trial.md#evidence-review). Three held for unsupported or ambiguous claims. |
| **v6.0.3** | SQLite, device pairing and HTTPS | Complete · [SQLite tests](../../deja-vu-bff/src/private/__tests__/store.test.ts) and [loopback HTTPS tests](../../deja-vu-bff/src/private/__tests__/server.test.ts) passed on Mac. [Mobile client tests](../../deja-vu-app/src/pairing/__tests__/client.test.js) and an exchange with the Mac listener passed. Filip confirmed iPhone pairing over trusted HTTPS. SQLite showed one device and no pending code. The iPhone retained the pairing in Keychain after an app restart. Filip confirmed that the iPhone reconnected after Wi-Fi was restored without pairing again. Filip confirmed both [negative checks](../../README.md#verify-pairing-on-an-iphone) on iPhone. The isolated test rejected untrusted TLS and cleared the test token and preview preference after revocation. The original pairing stayed intact. |
| **v6.0.4** | OpenAI endpoint, validation, limits and failure handling | Complete offline · [HTTPS route](../../deja-vu-bff/src/private/__tests__/server.test.ts), [limits](../../deja-vu-bff/src/private/__tests__/limits.test.ts), [usage and latency](../../deja-vu-bff/src/private/__tests__/generate.test.ts) and [cited prose checks](../../deja-vu-bff/src/private/__tests__/report.test.ts) passed with fictional inputs and simulated Sol responses. Live generation remains disabled. |
| **v6.0.5** | iPhone privacy settings | Complete · [Consent tests](../../deja-vu-app/src/pairing/__tests__/privacy.test.js), 273 app tests, 22 BFF tests, typechecks, Storybook and iOS export passed. Filip confirmed on iPhone that disabling reports clears note permission and enabling reports again leaves notes off. After a [full restart](../../README.md#ai-report-privacy-on-iphone), reports stayed on and notes stayed off in preview. No transfers. |
| **v6.0.6** | Morning Report integration | Complete offline · [Snapshot](../../deja-vu-app/src/recall/__tests__/dailySnapshot.test.js), [regeneration and cache](../../deja-vu-app/src/recall/__tests__/reportSession.test.js) and [mobile HTTPS](../../deja-vu-bff/src/private/__tests__/server.test.ts) verified with fictional data. 281 app and 22 BFF tests, both typechecks, Storybook and iOS export passed. Live mode off. |
| **v6.0.7** | First personal report tests | In progress · [Retention and deletion](../adr/0019-private-ai-reports.md#retention-and-deletion) documented. Mac TLS and disabled route checked. [Six fictional Sol drafts](../experiments/ai/cited-trial.md) completed, five passed after offline fixes. Device checks passed. Two separately authorized calls returned provider HTTP 200. A trial limit message masked the first outcome. The second returned BFF 502 and the iPhone correctly displayed local copy. [Offline regression tests](../../deja-vu-bff/src/private/__tests__/report.test.ts) cover equivalent multiple-workout wording. The actual rejected wording is unknown. [Session tests](../../deja-vu-app/src/recall/__tests__/reportSession.test.js) now verify that validation failures remain distinguishable from quota limits. The BFF now records a content-free [rejection code](../../README.md#private-report-endpoint) for each failed draft. Replaying the six saved Sol drafts reproduced the known late-entry rejection as `later-morning`. A third personal call on 18 December was rejected as `unlisted-term` (`rated` in a sentence about today's feeling-rested score). The validator now accepts today's scores described as ratings and still rejects changed values, timed later entries and extra claims. Filip then chose [two validation tiers](../adr/0015-report-writing.md#cited-prose): factual and display checks reject, wording checks only warn. Review the warnings after about two weeks of daily use. AI display remains unconfirmed. Live mode off. A new attempt requires separate approval. |

Plan stable identifiers, versioning, edits and deletion for later synchronization. Qdrant is outside this release.

**Done when** an opted-in athlete can read a validated personal report on iPhone, with and without notes, reveal the original local summary, regenerate after a check-in edit and still see the local summary when generation fails.

### v6.1 · Local history and feedback

Keep report versions and feedback in SQLite on the iPhone. Reopen a previous date without regenerating the report. Bind feedback to the exact version shown.

Offer a separate, confirmed action to permanently delete all local AI report versions, feedback and linked evidence snapshots. Preserve the original check-ins, notes, workout feedback and HealthKit records. Re-enabling AI allows new reports and cannot restore deleted history.

Offer [optional feedback](../adr/0016-report-feedback.md) only for generated reports. Review accuracy independently of usefulness. Follow the [evaluation plan](report-feedback.md) before considering another writer or fine-tuning.

**Done when** saved reports survive relaunch, a regenerated version stays distinct, Useful, Not useful and Dismiss work independently per version, and deletion removes the associated local evidence.

### v6.2 · Qdrant and synchronization

Track pending changes and indexed revisions in SQLite on the iPhone. Use a dedicated Déjà Vu collection, separate from Triathlon Coach. Define synchronization consent and retention before indexing personal data. Support historical import, edits and deletion. Keep original records on the phone. Keep any indexed AI reports separate from first-hand evidence.

**Done when** a repeated sync produces no duplicates, corrections and deletions propagate, and Daily and local history remain usable with Qdrant offline.

### v6.3 · Semantic recall

Retrieve relevant experiences from approved notes for the selected athlete and reference date. Keep semantic results separate from physiological matches and their denominators. Resolve source evidence locally. Generated prose cannot establish a historical fact.

**Done when** a fictional paraphrase retrieves the intended experience, later observations cannot affect matching, and missing results or an unavailable index leave the existing report path usable.

### v6.4 · Evaluate RAG

Compare reports on the same held-out scenarios with retrieval enabled and disabled. Hold the model, writing instructions and base evidence fixed. Review factual support and usefulness separately. Record latency and cost.

**Done when** a reproducible comparison documents gains, regressions and the decision about whether to enable retrieval by default.

## Open research

- Evaluate similarity thresholds, check-in weights, sparse sampling and [HRV hypotheses](../research/hrv-research-todo.md) against held-out dates. Account for [selection effects](../research/recovery-audit.md#negative-control).
- Check historical workout coverage and relative load thresholds. Current sport zones apply retrospectively. Consider versioning them.
- Longer training blocks, race preparation and comebacks remain ideas.
