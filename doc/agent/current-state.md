# Déjà Vu handoff · 19 December 2026

## Start here · v6.2.5 manual import

Read [AGENTS.md](../../AGENTS.md), [working context](context.md) and the [release plan](../plan/roadmap.md#release-plan). Discuss in Polish and keep updates short.

**v6.2.3 decision** · [ADR 0021](../adr/0021-morning-note-embeddings.md) selects OpenAI `text-embedding-3-large`, Qdrant Cloud and GPT-5.4 mini. The [paired trial](../experiments/ai/semantic-mini.md) recovered 16/16 known targets and declined 8/8 controls. The experimental local runners and three model downloads were removed. The future report sentence verifier is a separate idea.

**v6.2.4 verified offline** · [Schema 2](../adr/0018-sqlite-and-semantic-recall.md#identity-and-revisions) preserves history and adds an empty sync table. No automatic check-in hooks or network dispatch. The Mac SQLCipher check used a synthetic database. Physical iPhone upgrade remains unverified.

**v6.2.5 verified with fictional data** · [Manual import](../../README.md#preview-historical-import-on-iphone) covers all possible SecureStore days. Local preview is available after pairing. The owner requested live import. Local flags are enabled and the private listener returned 401 to an unauthenticated HTTPS request. Only the owner can approve import in the app. The permanent collection was provisioned empty. The paid test used a disposable collection. Check the preview and encrypted migration on iPhone.

**Next** · v6.2.6 should propagate creations, edits and deletions after separate consent. Keep local check-ins usable offline. Validate on unseen fictional cases and verify provider retention before personal use. No agent-initiated personal transfers are authorized. Keep earlier iPhone checks open.

## What Filip means by “Something familiar”

Read the [original fictional report](../product/morning-report.md). The central question is “Have I felt like this before? What did I do, and how did it go?” Filip explicitly wants an experience in its day context. A text match alone would be incomplete. Give history more space than measurements already visible on Daily.

- Example from the discussion, entirely fictional. A note about staying up late working on a project can recall a differently worded note about coding late. Compare the eligible morning context, such as sleep, HRV relative to baseline, sleeping heart rate, previous load and subjective ratings. Show the relevant workout, how it felt and what was observed the next morning when available.
- **Selection comes first.** Only use evidence available by the relevant morning cutoff. Never let a later edit, that day's training, post-workout feedback or recovery select or rerank a similar morning. Resolve outcomes after choosing the match, within the selected reference date. Preserve missingness and distinguish days, sessions, ratings and paired readings.
- Keep [physiological matches](../adr/0005-personalized-morning-similarity.md) and semantic recall distinct. Their counts must not mix. A single memory is one experience. Resolve dates and source records on the phone. A generated report cannot establish an event. Avoid advice, prediction and causal claims.
- The previous chat discussed presenting physiological overlap, semantic overlap or both. Hybrid ranking and embedding an entire day were **not approved**. Context for display and evidence used to retrieve a morning are separate decisions.

## Roadmap and implementation anchors

The following v6.2 breakdown was proposed in chat. The [roadmap](../plan/roadmap.md#release-plan) governs scope and ordering. These substeps are working labels.

| Step | Work |
| --- | --- |
| 6.2.1 | Design agreed in ADR 0021. |
| 6.2.2 | Mac BFF cloud connection and isolated collection verified. |
| 6.2.3 | Original benchmark complete. |
| 6.2.3a | Larger local model tested on fictional inputs. |
| 6.2.3b | Local verification trial complete. Neither variant passed. |
| 6.2.3c | Paired verification complete. OpenAI selected for embedding and semantic verification. |
| 6.2.4 | Local SQLite queue complete and tested offline. |
| 6.2.5 | Manual historical import tested on fictional entries. Device check pending. |
| 6.2.6 | Propagate creations, edits and deletions. |
| 6.2.7 | Verify idempotent retries, revision ordering, deletion and offline operation. Daily and history must remain usable without Qdrant. |

[ADR 0018](../adr/0018-sqlite-and-semantic-recall.md#identity-and-revisions) already covers opaque source UUIDs, durable revisions, pending changes, deletion acknowledgement and recovery. The [check-in store](../../deja-vu-app/src/checkin/store.ts) uses SecureStore and in-memory revision counters. The [history database](../../deja-vu-app/src/history/store.ts) exposes a separate [sync queue](../../deja-vu-app/src/sync/store.ts) through the iPhone adapter. Keep original records on the phone. No migration of check-ins or workout feedback has been agreed.

**v6.3** retrieves relevant experiences and enriches the writer input. Inspect [Daily snapshot](../../deja-vu-app/src/recall/dailySnapshot.ts), [context V2](../../deja-vu-app/src/recall/reportContextV2.ts) and [BFF evidence](../../deja-vu-bff/src/private/writer.ts). Keep local lookup maps out of provider requests. **v6.4** compares reports with and without retrieval on held-out scenarios, holding the writer and base evidence fixed. Score factual support and usefulness separately and record cost and latency.

## What is running and what is authorized

- The signed v6.1 development build with SQLCipher was installed over the existing iPhone app and launched with Metro. The later icon change only needs a JS refresh. Preserve pairing, Keychain entries and existing history. See [Mac setup](../../README.md#private-bff-pairing-on-the-mac).
- On 19 December Metro was listening on 8081. The temporary HTTPS listener on 3443 was gone. Its app flag had remained on, so it was restored to `EXPO_PUBLIC_PRIVATE_REPORTS_ENABLED=false` in the ignored local environment. Reload to apply. Recheck live state before testing.
- All previously authorized personal trials are exhausted. The last two v6.1 trials each used both calls. No ongoing personal trial is authorized. Respect [AGENTS.md](../../AGENTS.md) and [ADR 0019](../adr/0019-private-ai-reports.md). A report permission does not grant permission to embed, index, export or train on personal data. Implement and verify ADR 0021 before enabling personal synchronization.
- The BFF local environment has entries for `OPENAI_API_KEY`, `QDRANT_URL` and `QDRANT_API_KEY`. Keep values server-side. No personal Qdrant sync or training has been implemented.

## Delivered and still to verify

**v6.0** · [Sol and GPT-5.4 mini](../adr/0020-structured-report-verification.md) both use strict Structured Outputs. Sol writes independent sentences. Mini verifies each against the same approved evidence. TypeScript checks explicit quantities and filters rejected sentences. Both sections must survive. Keep local fallback and View local summary. See the [24 fictional calls](../experiments/ai/verification.md) before changing the pipeline. One automatic and four manual report attempts per local day are the defaults. Each report can use two provider calls.

Filip confirmed a report with notes and successful regeneration after editing. The iPhone showed View local summary. Explicit confirmation of opening that disclosure and of a notes-off run remains outstanding. Do not assume either from provider success.

**v6.1** · [Settings → Report history](../../deja-vu-app/src/history/ReportHistory.tsx) reopens saved versions offline. Daily and history use subtle thumbs and a dismiss icon, each with a 44-point target. One choice per version. Dismiss is unrated. Editing or deleting a source leaves earlier report text intact. Confirm deletion of one version or all history separately. No backfill for older reports.

Filip asked whether Useful reports retain context. [ADR 0016](../adr/0016-report-feedback.md) and the store retain the displayed text, writer and prompt version, plus a limited snapshot of ratings, summarized measures and aggregates while unanswered or Useful. Negative votes and dismissal discard the snapshot. Prose may paraphrase notes. Original notes, individual experiences, full provider inputs, prompt text and sentence verdicts are absent. Full replay, model training and a future local verifier are ideas requiring separate review. See the [evaluation plan](../plan/report-feedback.md).

Checks passed on 18 December with 285 app tests, 24 BFF tests, both typechecks, iOS export and Xcode builds. A signed simulator reopened two fictional versions, preserved distinct votes and cleared history. Storybook built successfully on retry with a higher file limit. All three icons passed interaction checks. **Pending on physical iPhone** · confirm the [history checklist](../product/iphone-checks.md#report-history), especially Useful filtering after relaunch. Use disposable fictional records for destructive checks. Keep v6.1 open until verified.

Relevant commits on main are `4052751` (history), `8e49218` (device deployment) and `a34dd1d` (feedback icons). [Storybook](../adr/0017-storybook-component-docs.md) includes Report → History → Feedback and Pages → App with fictional data. Keep unrelated Chromatic work separate.
