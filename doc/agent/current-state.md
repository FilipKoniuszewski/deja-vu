# Déjà Vu handoff

## Active work · v6.1 · Local history and feedback

Filip moved to [v6.1](../plan/roadmap.md#release-plan) after confirming report regeneration on iPhone. The three v6.0 personal reports used all six approved calls. Live mode is off. Preserve pairing. Confirm the notes-off case and local disclosure when convenient. Review report direction against the [original example](../product/morning-report.md).

[Settings → Report history](../../deja-vu-app/src/history/ReportHistory.tsx) lists saved versions and Useful reports offline. See [feedback](../adr/0016-report-feedback.md) and [storage](../adr/0018-sqlite-and-semantic-recall.md#report-history). The new native SQLCipher build and updated BFF are required. No backfill. Verify [device behavior](../product/iphone-checks.md#report-history) before closing v6.1. The signed build was installed over the existing iPhone app and launched with Metro. Confirm Report history on the device.

On 18 December, 285 app tests, 24 BFF tests, both typechecks, iOS export and Xcode builds passed. A signed simulator reopened two fictional versions with distinct vote states and cleared history. Storybook built and history interactions passed. Component doc generation hit a file watcher limit.

Filip approved the compact layout. [Daily](../../deja-vu-app/src/recall/DailySummary.tsx) keeps a short count summary with sparse data. [Joint observations](../adr/0011-daily-report.md#training-and-the-next-morning) can now describe HRV direction and feeling rested together. Review Report → DailySummary → Shared Comparisons in Storybook. The fictional example has six shared pairs and seven HRV pairs.

## Settings

The [gear beside the logo](../../deja-vu-app/src/settings/Settings.tsx) opens Data sources for the selected Daily date and Mac connection for pairing and AI privacy. The latter requires a configured iPhone origin. Storybook navigation, 285 app tests, typecheck and iOS export passed. Check [native sheet behavior](../product/iphone-checks.md) on iPhone. Rebuild for SQLCipher.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) has 201 stories. The seven components that read HealthKit or SecureStore now delegate rendering to presentational views with stories: check-in cards and forms, HeartButton and HeartDetails, TrendsView, TrainingOutcomesView, the SimilarMornings views and the Overview day views. The containers keep reads, modals and the native day pager. **Pages → App** runs the whole app on a fictional athlete through HealthKit and SecureStore mocks. The containers' behavior is unchanged, but check the check-in sheets, zone sheet, trends and Similar mornings on an iPhone. Web Storybook skips `onTextLayout`, so workout notes show no Read more. The [Chromatic workflow](../../.github/workflows/chromatic.yml) waits for Filip's account and the `CHROMATIC_PROJECT_TOKEN` repository secret. The free plan includes 5,000 snapshots per month. TurboSnap snapshots only changed stories. The six Pages stories skip snapshots.

## Boundaries

The private report route is opt-in. The trial fallback for incomplete weekly load is separate from Daily. Semantic uploads and training are not enabled.
