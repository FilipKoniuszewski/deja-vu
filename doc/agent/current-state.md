# Déjà Vu handoff

## Active work · v5.4

Finish the short report in **Daily → Morning Report**. The report runs on the phone. The headline counts similar mornings. Once workout metadata arrives, a second line distinguishes sessions from workout days. Training can show satisfaction among harder-than-expected sessions when feedback is complete. The next morning uses eligible paired observations.

## Next change

1. Review [DailySummary and Observation](../../deja-vu-app/src/recall/SimilarMornings.tsx), [dailyPreview](../../deja-vu-app/src/recall/dailyReport.ts) and [Daily tests](../../deja-vu-app/src/recall/__tests__/dailyReport.test.js).
2. Try one compact layout with a short narrative first and one clear path to Explore. Compare the local summary with a separate fictional preview of 45–60 words from [variant C](../experiments/ai/openai-prompts.json). Keep fictional text out of personal history.
3. Preserve the [narrative and HRV controls](context.md#where-information-belongs), skeleton, refresh behavior and manual search on earlier dates. Keep the local report usable with sparse data. No new HealthKit reads or AI calls are needed.

## Verification still open

Check a double day, missing metadata, missing ratings, no matches and an edited rating. Verify larger text, VoiceOver, Reduce Motion and startup latency on an iPhone using the [device checklist](../product/iphone-checks.md). Stop for Filip’s feedback before settling the layout.

## Component documentation

[Storybook](../adr/0017-storybook-component-docs.md) covers Skeleton, ZoneDistribution and RecoveryPanel. Next, add stories for the remaining presentational components, then split HealthPanel, SimilarMornings and WorkoutHeart before documenting them. Chromatic needs Filip's account and a token outside Git.

## Boundaries

[Sol with prompt C](../adr/0015-report-writing.md) is the choice for fictional trials. The trial fallback for incomplete weekly load is separate from Daily. Personal reports, uploads and report votes have no production integration. See the [roadmap](../plan/roadmap.md) before moving beyond layout.
