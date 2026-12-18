# Déjà Vu handoff

## Active work · v6.0.7 · Prepare for a personal trial

[Daily](../../README.md#morning-report-integration) stays local. Both live flags remain off. [Six fictional C-sources-1 calls](../experiments/ai/cited-trial.md) used the full authorization. Five passed offline replay after validation fixes. Keep the late note fallback. No further paid calls or personal transfers are authorized.

On 18 December the Mac listener rejected unauthenticated device checks (401) and had no reports route (404). The client rejected an untrusted certificate. [Provider defaults and deletion limits](../adr/0019-private-ai-reports.md#retention-and-deletion) are documented. Project-specific controls remain unverified. Filip verified that toggling reports off and back on leaves notes off. He confirmed that reports stayed on and notes stayed off after a [full restart](../../README.md#ai-report-privacy-on-iphone), completing v6.0.5. Complete [connection checks](../../README.md#verify-pairing-on-an-iphone) before requesting personal trial approval. Preview preferences do not carry over. History across launches belongs to v6.1.

Filip approved the compact layout. [Daily](../../deja-vu-app/src/recall/DailySummary.tsx) keeps a short count summary with sparse data. [Joint observations](../adr/0011-daily-report.md#training-and-the-next-morning) can now describe HRV direction and feeling rested together. Review Report → DailySummary → Shared Comparisons in Storybook. The fictional example has six shared pairs and seven HRV pairs.

v6.0.1 is complete offline. [ReportContextV2](../../deja-vu-app/src/recall/reportContextV2.ts) uses fictional snapshots. Daily still uses local copy. Verification on 18 December 2026 passed 265 app tests, 11 BFF tests and both typechecks.

## Next steps

Follow the [agreed implementation sequence](../plan/roadmap.md#implementation-sequence).

The [private Mac listener](../../README.md#private-bff-pairing-on-the-mac) now supports HTTPS pairing and token checks. SQLite expiry, one-time codes, revocation and loopback TLS passed in 14 BFF tests plus typecheck. The [iPhone panel](../../deja-vu-app/src/pairing/MacConnection.tsx) requires a separate public HTTPS origin. 269 app tests, 14 BFF tests, both typechecks, Storybook and the iOS export passed. The mobile protocol ran against the Mac listener using an in-memory vault. Filip confirmed iPhone pairing over trusted HTTPS. SQLite showed one device and no pending code. After restarting the app, Filip confirmed the connection worked without a new code. The [Mac connection panel](../../README.md#verify-pairing-on-an-iphone) showed the saved Keychain pairing. Filip confirmed that restoring Wi-Fi reconnected the iPhone without a new code. Test certificate rejection and revocation on a separate HTTPS port with an isolated store to preserve the active pairing.

Verify clipping, accessibility, rating edits and the distinct HRV count on an iPhone using the [device checklist](../product/iphone-checks.md). Web shows full paragraphs. No native rebuild is needed.

The 17 design questions are settled. Follow [ADR 0019](../adr/0019-private-ai-reports.md). A validated AI narrative replaces only the local prose, with View local summary on demand. Keep the active pairing intact during negative tests.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) has 188 stories. The seven components that read HealthKit or SecureStore now delegate rendering to presentational views with stories: check-in cards and forms, HeartButton and HeartDetails, TrendsView, TrainingOutcomesView, the SimilarMornings views and the Overview day views. The containers keep reads, modals and the native day pager. **Pages → App** runs the whole app on a fictional athlete through HealthKit and SecureStore mocks. The containers' behavior is unchanged, but check the check-in sheets, zone sheet, trends and Similar mornings on an iPhone. Web Storybook skips `onTextLayout`, so workout notes show no Read more. The [Chromatic workflow](../../.github/workflows/chromatic.yml) waits for Filip's account and the `CHROMATIC_PROJECT_TOKEN` repository secret. The free plan includes 5,000 snapshots per month. TurboSnap snapshots only changed stories. A full build uses 183 because page stories skip snapshots.

## Boundaries

[Sol with prompt C](../adr/0015-report-writing.md) is the choice for fictional trials. The trial fallback for incomplete weekly load is separate from Daily. Personal reports, uploads and report votes have no production integration.
