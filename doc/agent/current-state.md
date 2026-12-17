# Déjà Vu handoff

## Active work · v5.4

**Daily → Morning Report** now uses [DailySummary](../../deja-vu-app/src/recall/DailySummary.tsx). Compact counts wrap as needed above Training and The next morning. Counts take priority when observations are missing. [Daily calculations](../../deja-vu-app/src/recall/dailyReport.ts) remain local.

Compare Local and Fictional Variant C under [Report → DailySummary](../../deja-vu-app/src/recall/__stories__/DailySummary.stories.tsx) in Storybook. Only the story contains the adapted trial text. Web shows full paragraphs. Verify the four-line limit, chevrons and HRV disclosure on iPhone before deciding on the layout.

## Verification still open

Check a double day, missing metadata, missing ratings, no matches and an edited rating. Verify larger text, VoiceOver, Reduce Motion and startup latency on an iPhone using the [device checklist](../product/iphone-checks.md). Stop for Filip’s feedback before settling the layout.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) covers every presentational component: Chevron, Skeleton, DateNavigator, RecentLoadRow, ZoneDistribution, BaselineComparison, OutcomePanel, RecoveryPanel, ReportPreview, HrvByLoad and FamiliarMornings. Next, split the components that read HealthKit or SecureStore themselves: HealthPanel, SimilarMornings, WorkoutHeart, WeeklyTrends, TrainingOutcomes, MorningCheckIn and WorkoutCheckIn. Chromatic needs Filip's account and a token outside Git.

## Boundaries

[Sol with prompt C](../adr/0015-report-writing.md) is the choice for fictional trials. The trial fallback for incomplete weekly load is separate from Daily. Personal reports, uploads and report votes have no production integration. See the [roadmap](../plan/roadmap.md) before moving beyond layout.
