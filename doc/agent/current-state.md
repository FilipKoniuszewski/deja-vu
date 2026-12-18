# Déjà Vu handoff

## Active work · v6.0.7 · Prepare for a personal trial

[v6.0.6](../plan/roadmap.md#implementation-sequence) passed offline. The mobile client used temporary HTTPS credentials, fictional evidence and a simulated Sol response. [Daily](../../README.md#morning-report-integration) remains local by default. Keep both report flags off. No personal transfer or paid run has been authorized. The old comparison CLI was retired.

Before any personal trial, finish [transport and retention checks](../adr/0019-private-ai-reports.md#transport-and-storage), test [privacy preferences](../../README.md#ai-report-privacy-on-iphone) on device and obtain separate explicit authorization. Preview preferences do not carry over. The new cited prompt has not had a paid fictional evaluation. Inspect **Report → DailySummary** stories for the gated states. History across launches belongs to v6.1.

Filip approved the compact layout. [Daily](../../deja-vu-app/src/recall/DailySummary.tsx) keeps a short count summary with sparse data. [Joint observations](../adr/0011-daily-report.md#training-and-the-next-morning) can now describe HRV direction and feeling rested together. Review Report → DailySummary → Shared Comparisons in Storybook. The fictional example has six shared pairs and seven HRV pairs.

v6.0.1 is complete offline. [ReportContextV2](../../deja-vu-app/src/recall/reportContextV2.ts) uses fictional snapshots. Daily still uses local copy. Verification on 18 December 2026 passed 265 app tests, 11 BFF tests and both typechecks.

## Next steps

Follow the [agreed implementation sequence](../plan/roadmap.md#implementation-sequence). v6.0.2 is complete. [Six live fictional drafts](../experiments/ai/note-trial.md#evidence-review) cost an estimated USD 0.024772. Preserve the late-edit and withheld-HRV cases for v6.0.4 validation. The six-call authorization is exhausted. No personal data is authorized for transfer.

The [private Mac listener](../../README.md#private-bff-pairing-on-the-mac) now supports HTTPS pairing and token checks. SQLite expiry, one-time codes, revocation and loopback TLS passed in 14 BFF tests plus typecheck. The [iPhone panel](../../deja-vu-app/src/pairing/MacConnection.tsx) requires a separate public HTTPS origin. 269 app tests, 14 BFF tests, both typechecks, Storybook and the iOS export passed. The mobile protocol ran against the Mac listener using an in-memory vault. Filip confirmed iPhone pairing over trusted HTTPS. SQLite showed one device and no pending code. After restarting the app, Filip confirmed the connection worked without a new code. The [Mac connection panel](../../README.md#verify-pairing-on-an-iphone) showed the saved Keychain pairing. Test offline recovery, certificate rejection and revocation on a test setup without revoking the active pairing.

Verify clipping, accessibility, rating edits and the distinct HRV count on an iPhone using the [device checklist](../product/iphone-checks.md). Web shows full paragraphs. No native rebuild is needed.

The 17 design questions are settled. Follow [ADR 0019](../adr/0019-private-ai-reports.md). A validated AI narrative replaces only the local prose, with View local summary on demand. Certificate trust, provider retention and deletion still need verification before personal transfers.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) has 188 stories. The seven components that read HealthKit or SecureStore now delegate rendering to presentational views with stories: check-in cards and forms, HeartButton and HeartDetails, TrendsView, TrainingOutcomesView, the SimilarMornings views and the Overview day views. The containers keep reads, modals and the native day pager. **Pages → App** runs the whole app on a fictional athlete through HealthKit and SecureStore mocks. The containers' behavior is unchanged, but check the check-in sheets, zone sheet, trends and Similar mornings on an iPhone. Web Storybook skips `onTextLayout`, so workout notes show no Read more. The [Chromatic workflow](../../.github/workflows/chromatic.yml) waits for Filip's account and the `CHROMATIC_PROJECT_TOKEN` repository secret. The free plan includes 5,000 snapshots per month. TurboSnap snapshots only changed stories. A full build uses 183 because page stories skip snapshots.

## Boundaries

[Sol with prompt C](../adr/0015-report-writing.md) is the choice for fictional trials. The trial fallback for incomplete weekly load is separate from Daily. Personal reports, uploads and report votes have no production integration.
