# Architecture decisions

Start with [Daily](0011-daily-report.md), [morning similarity](0005-personalized-morning-similarity.md) or the [report feedback plan](../plan/report-feedback.md).

## Writing a decision

Use [`$create-adr`](../../.agents/skills/create-adr/SKILL.md) or copy the [template](template.md). Pick the next four-digit number and add one row to the relevant table. One ADR owns each rule. Others link to it.

Status is **Accepted**, **Provisional** (thresholds still evaluated on device), **Planned** (not implemented) or **Superseded by ADR NNNN**. Missing authors and dates were filled from each record’s first Git commit.

## Reports and feedback

| Decision                                                                 | Key point                                                                                                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| [0011 · The Daily morning report](0011-daily-report.md)                  | Ask for a check-in or skip before showing today’s report. Start historical searches on request and reuse completed work.   |
| [0009 · Selecting report observations](0009-report-observations.md)      | Choose up to three observations by evidence coverage. Keep the matched dates fixed.                                        |
| [0010 · Individual memories](0010-familiar-mornings.md)                  | Show up to five documented experiences separately from group statistics.                                                   |
| [0012 · HRV against a fixed prior average](0012-hrv-recovery-context.md) | Compare both readings against the same earlier average. Keep the number of eligible pairs visible.                         |
| [0014 · Versioned report context](0014-report-context.md)                | Give the writer eligible observations and source tokens. Resolve dates locally.                                            |
| [0015 · Choosing the report writer](0015-report-writing.md)              | Use GPT-6.2 Sol with prompt C for supported examples. Keep a local fallback for insufficient evidence.                     |
| [0020 · Sentence verification](0020-structured-report-verification.md)   | **Provisional** · Let Sol write independent sentences and use a separate verifier to retain supported observations.        |
| [0019 · Private AI reports](0019-private-ai-reports.md)                  | **Accepted** · Replace only the Daily narrative with a validated AI report and keep the local summary available on demand. |
| [0016 · Report feedback and training examples](0016-report-feedback.md)  | **Provisional** · Let the athlete rate a specific AI report once. Keep useful examples available for review on the phone.  |

## Measurements and matching

| Decision                                                                          | Key point                                                                                                                 |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [0005 · Personalized morning similarity](0005-personalized-morning-similarity.md) | Rank up to 20 mornings from the last 365 days. Only information available by the morning cutoff can influence similarity. |
| [0007 · Overnight heart metrics](0007-sleep-aligned-heart-metrics.md)             | Use recorded sleep intervals for HRV and sleeping heart rate. Keep resting heart rate separate.                           |
| [0004 · Time in heart rate zones](0004-workout-heart-rate.md)                     | Estimate zone time from workout-linked samples. Show how much of the session the readings cover.                          |
| [0008 · Relative daily training load](0008-relative-daily-load.md)                | Compare each training day with its preceding 42 local days. Require at least 12 fully scored days.                        |
| [0006 · Workout heart rate series in Swift](0006-swift-healthkit-series.md)       | Expand HealthKit series in Swift. Keep scoring and zone calculations in TypeScript.                                       |

## Storage and infrastructure

| Decision                                                                            | Key point                                                                                                                               |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [0003 · Morning check-in storage](0003-morning-check-in-storage.md)                 | Keep one check-in per local date in the iOS Keychain, independent of workout feedback.                                                  |
| [0013 · Workout feedback versions](0013-workout-feedback.md)                        | Save feedback per workout. Only explicit version 2 responses qualify for intensity highlights.                                          |
| [0002 · The mobile BFF and the data boundary](0002-mobile-bff.md)                   | The demo backend serves fictional data. Personal HealthKit reads and reports stay on the phone.                                         |
| [0001 · Bun and the TypeScript toolchain](0001-bun-as-the-runtime-and-toolchain.md) | Use Bun 1.4.5 in both packages. Metro bundles the app and Hermes runs it on iOS.                                                        |
| [0023 · Bun formatter](0023-bun-formatter.md)                                       | **Accepted** · Use `bun fmt` for supported files and automatically format staged JavaScript and TypeScript before commit.               |
| [0017 · Storybook for component documentation](0017-storybook-component-docs.md)    | Document presentational components in a web Storybook rendered through react-native-web, using fictional data only.                     |
| [0018 · SQLite and semantic recall](0018-sqlite-and-semantic-recall.md)             | **Accepted** · Use separate SQLite databases on the Mac and iPhone for structured records and reserve Qdrant for semantic search.       |
| [0021 · Morning note embeddings](0021-morning-note-embeddings.md)                   | **Accepted** · Use OpenAI embeddings, Qdrant Cloud and GPT-5.4 mini to retrieve and verify approved morning notes.                      |
| [0022 · Production backend on Railway](0022-railway-production-backend.md)          | **Accepted** · Run production on Railway and Dev on the Mac, with separate keys and Qdrant collections. Oracle never had free capacity. |
