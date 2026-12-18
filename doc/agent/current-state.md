# Déjà Vu handoff

## Active work · v6.0.7 · Verify personal report display

[v6.0.7a–e](../plan/roadmap.md#implementation-sequence) are complete. [ADR 0020](../adr/0020-structured-report-verification.md) replaces the old wording checks after personal drafts fell back to the local summary. Sol writes sentence arrays. GPT-5.4 mini checks each sentence against the same approved evidence. The Mac filters unsupported sentences. Both sections must survive. The [24 fictional calls](../experiments/ai/verification.md) are complete.

v6.0.7f passed the first iPhone display check. Filip confirmed Include notes was on. Verify View local summary, a report without notes and regeneration after editing. Review future drafts against the [original example](../product/morning-report.md). On 18 December Filip authorized one time-limited test of up to three reports, six calls and an estimated USD 0.10 total. Do not reuse this approval for a new session. Live permissions start off again. Keep both report flags off outside approved trials. Preserve pairing. [Provider retention](../adr/0019-private-ai-reports.md#retention-and-deletion) applies to both calls. Project-specific controls remain unverified.

Verified on 18 December with 283 app tests, 24 BFF tests, both typechecks, iOS export, Storybook build and privacy stories. The HTTPS loopback test uses simulated models. History across launches belongs to v6.1.

Filip approved the compact layout. [Daily](../../deja-vu-app/src/recall/DailySummary.tsx) keeps a short count summary with sparse data. [Joint observations](../adr/0011-daily-report.md#training-and-the-next-morning) can now describe HRV direction and feeling rested together. Review Report → DailySummary → Shared Comparisons in Storybook. The fictional example has six shared pairs and seven HRV pairs.

v6.0.1 is complete offline. [ReportContextV2](../../deja-vu-app/src/recall/reportContextV2.ts) uses fictional snapshots. Daily still uses local copy. Verification on 18 December 2026 passed 265 app tests, 11 BFF tests and both typechecks.

## Next steps

Follow the [agreed implementation sequence](../plan/roadmap.md#implementation-sequence).

v6.0.3 is complete. Filip confirmed iPhone pairing, Keychain persistence and recovery after Wi-Fi loss. Both isolated iPhone checks passed using the mobile client, Expo fetch and separate Keychain entries. The untrusted listener received a connection without an HTTP request. The trusted listener accepted the temporary token, revoked it and rejected the next check. The client cleared the token and preview preference. The test listeners and temporary UI were removed. The [private Mac listener](../../README.md#private-bff-pairing-on-the-mac) retained its original pairing.

Verify clipping, accessibility, rating edits and the distinct HRV count on an iPhone using the [device checklist](../product/iphone-checks.md). Web shows full paragraphs. No native rebuild is needed.

The 17 design questions are settled. Follow [ADR 0019](../adr/0019-private-ai-reports.md) and [ADR 0020](../adr/0020-structured-report-verification.md). A validated AI narrative replaces only the local prose, with View local summary on demand. Keep the active pairing intact during negative tests.

## Settings

The [gear beside the logo](../../deja-vu-app/src/settings/Settings.tsx) opens Data sources for the selected Daily date and Mac connection for pairing and AI privacy. The latter requires a configured iPhone origin. Storybook navigation, 282 app tests, typecheck and iOS export passed. Check [native sheet behavior](../product/iphone-checks.md) on iPhone. No rebuild needed.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) has 198 stories. The seven components that read HealthKit or SecureStore now delegate rendering to presentational views with stories: check-in cards and forms, HeartButton and HeartDetails, TrendsView, TrainingOutcomesView, the SimilarMornings views and the Overview day views. The containers keep reads, modals and the native day pager. **Pages → App** runs the whole app on a fictional athlete through HealthKit and SecureStore mocks. The containers' behavior is unchanged, but check the check-in sheets, zone sheet, trends and Similar mornings on an iPhone. Web Storybook skips `onTextLayout`, so workout notes show no Read more. The [Chromatic workflow](../../.github/workflows/chromatic.yml) waits for Filip's account and the `CHROMATIC_PROJECT_TOKEN` repository secret. The free plan includes 5,000 snapshots per month. TurboSnap snapshots only changed stories. The six Pages stories skip snapshots.

## Boundaries

The private report route is opt-in. The trial fallback for incomplete weekly load is separate from Daily. Report history, semantic uploads and report votes have no production integration.
