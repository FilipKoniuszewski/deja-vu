# Déjà Vu handoff

## Active work · v6.0.7 · Verify personal report display

[Daily](../../README.md#morning-report-integration) is back in preview. Both separately authorized personal calls on 18 December returned provider HTTP 200. The first client guard masked the initial outcome. On the second attempt the Mac returned 502 from draft validation and the iPhone displayed the correct local fallback. No report text was retained. Both authorizations are exhausted.

[Offline tests](../../deja-vu-bff/src/private/__tests__/report.test.ts) reproduced a false rejection of equivalent wording for multiple workouts. The specific cause of the personal rejection remains unknown. Preserve strict factual checks. Validation has [two tiers](../adr/0015-report-writing.md#cited-prose). Hard checks reject a draft, soft wording checks only warn. Each finding stores a content-free code (severity, rule, section, sentence, source key, fixed term). `bun run private:bff stats` prints them with 30-day usage. Review warnings after about two weeks of daily reports. Restart the listener before the next trial so the new schema applies. Keep both report flags off. A personal trial needs Filip's consent in the app settings or an explicit request. Fictional trials follow the [paid trial allowance](../../AGENTS.md#engineering).

On 18 December the Mac listener rejected unauthenticated device checks (401) and had no reports route (404). The client rejected an untrusted certificate. [Provider defaults and deletion limits](../adr/0019-private-ai-reports.md#retention-and-deletion) are documented. Project-specific controls remain unverified. Filip verified that toggling reports off and back on leaves notes off. He confirmed that reports stayed on and notes stayed off after a [full restart](../../README.md#ai-report-privacy-on-iphone), completing v6.0.5. The [connection checks](../../README.md#verify-pairing-on-an-iphone) passed. Obtain explicit approval for scope and cost before enabling a personal trial. Preview preferences do not carry over. History across launches belongs to v6.1.

Filip approved the compact layout. [Daily](../../deja-vu-app/src/recall/DailySummary.tsx) keeps a short count summary with sparse data. [Joint observations](../adr/0011-daily-report.md#training-and-the-next-morning) can now describe HRV direction and feeling rested together. Review Report → DailySummary → Shared Comparisons in Storybook. The fictional example has six shared pairs and seven HRV pairs.

v6.0.1 is complete offline. [ReportContextV2](../../deja-vu-app/src/recall/reportContextV2.ts) uses fictional snapshots. Daily still uses local copy. Verification on 18 December 2026 passed 265 app tests, 11 BFF tests and both typechecks.

## Next steps

Follow the [agreed implementation sequence](../plan/roadmap.md#implementation-sequence).

v6.0.3 is complete. Filip confirmed iPhone pairing, Keychain persistence and recovery after Wi-Fi loss. Both isolated iPhone checks passed using the mobile client, Expo fetch and separate Keychain entries. The untrusted listener received a connection without an HTTP request. The trusted listener accepted the temporary token, revoked it and rejected the next check. The client cleared the token and preview preference. The test listeners and temporary UI were removed. The [private Mac listener](../../README.md#private-bff-pairing-on-the-mac) retained its original pairing.

Verify clipping, accessibility, rating edits and the distinct HRV count on an iPhone using the [device checklist](../product/iphone-checks.md). Web shows full paragraphs. No native rebuild is needed.

The 17 design questions are settled. Follow [ADR 0019](../adr/0019-private-ai-reports.md). A validated AI narrative replaces only the local prose, with View local summary on demand. Keep the active pairing intact during negative tests.

## Settings

The [gear beside the logo](../../deja-vu-app/src/settings/Settings.tsx) opens Data sources for the selected Daily date and Mac connection for pairing and AI privacy. The latter requires a configured iPhone origin. Storybook navigation, 282 app tests, typecheck and iOS export passed. Check [native sheet behavior](../product/iphone-checks.md) on iPhone. No rebuild needed.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) has 197 stories. The seven components that read HealthKit or SecureStore now delegate rendering to presentational views with stories: check-in cards and forms, HeartButton and HeartDetails, TrendsView, TrainingOutcomesView, the SimilarMornings views and the Overview day views. The containers keep reads, modals and the native day pager. **Pages → App** runs the whole app on a fictional athlete through HealthKit and SecureStore mocks. The containers' behavior is unchanged, but check the check-in sheets, zone sheet, trends and Similar mornings on an iPhone. Web Storybook skips `onTextLayout`, so workout notes show no Read more. The [Chromatic workflow](../../.github/workflows/chromatic.yml) waits for Filip's account and the `CHROMATIC_PROJECT_TOKEN` repository secret. The free plan includes 5,000 snapshots per month. TurboSnap snapshots only changed stories. The six Pages stories skip snapshots.

## Boundaries

[Sol with prompt C](../adr/0015-report-writing.md) is the choice for fictional trials. The trial fallback for incomplete weekly load is separate from Daily. Personal reports, uploads and report votes have no production integration.
