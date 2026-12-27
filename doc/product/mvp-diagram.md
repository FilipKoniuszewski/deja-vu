# Data flow

Start with [current Daily reports](#current-daily-reports) and [training comparisons](#v8--training-comparisons). Earlier phases below document the implementation history, including retired Mac production paths.

## Phase 1 · Demo

```mermaid
flowchart TD
  A[Open morning report] --> B[React Native app]
  B -->|GET /v1/demo/mornings| C[Bun BFF]
  D[Fictional mornings] --> E[Filter by HRV and sleep duration]
  E --> F[Rank matches and count outcomes]
  F --> C
  C -->|JSON| G[Morning report]
  G -->|Compare mornings| H[Expand list on device]
  B -->|Connection error| I[Tap to retry]
  I --> B
```

In the BFF demo, a past morning qualifies when HRV is within 5 ms and sleep duration is within 30 minutes of today's values. Divide each absolute difference by its threshold and add the two results. Lower scores rank first. The more recent morning wins a tie. Rest days count toward similar mornings but do not enter the workout total.

## Phase 2 · Local sleep history

```mermaid
flowchart TD
  A[AutoSleep] -->|Write with permission| H[(HealthKit)]
  W[Apple Watch] --> H
  R[Deja Vu on iOS] -->|Request sleep read access| H
  H -->|Intervals and sources| S[Group asleep samples by source and wake date]
  S --> M[Merge overlaps and select the longest block per source]
  M --> P[Prefer AutoSleep then one Apple source]
  P --> V[Display sleep duration and source on device]
  H -->|No available samples| N[Show missing data]
```

Each row uses the current device time zone and covers 6 pm on the previous day through noon on the wake date, capped at the time of refresh. A selected block reaching its own cutoff is partial, including historical dates. These windows assume overnight sleep and may miss shift work or daytime sleep.

Count unspecified, core, deep and REM intervals. Subtract awake intervals from the same source and ignore in-bed entries. Merge overlaps within a source and split blocks at gaps longer than 90 minutes. Gaps never count as sleep. Use the longest block by time asleep. Identify AutoSleep by name or bundle ID, then fall back to an Apple bundle ID. Within the same priority, prefer the longest block. This heuristic can select a partial AutoSleep record over a longer Apple record. Show missing data if neither is available.

## Phase 3 · Heart metrics on the device

```mermaid
flowchart TD
  A[Read health data or refresh] --> B[Request read access to Apple Health]
  B --> C[Sleep by wake date]
  B --> D[SDNN samples in milliseconds]
  B --> E[Resting heart rate samples in bpm]
  C --> F[Selected asleep intervals with wake gaps removed]
  D --> H[Mean HRV and individual readings]
  F --> H
  F --> R[Read heart rate for each visible night]
  R --> S[Mean Sleeping HR within asleep intervals]
  E --> I[Latest Resting HR on the local calendar day]
  H --> J[Daily and Trends]
  I --> J
  S --> K[Daily]
  H --> L[Health comparisons at snapshot time capped at noon]
```

[ADR 0007](../adr/0007-sleep-aligned-heart-metrics.md) defines sample selection. Missing sleep leaves both sleep-aligned metrics unavailable. Resting HR remains independent and can change during the day.

## Phase 4 · Workout history on the device

```mermaid
flowchart TD
  A[Read or refresh Apple Health] --> B[Workouts starting in the selected seven calendar days]
  B --> C[Keep one record per HealthKit UUID]
  C --> D{Cycling with power support?}
  D -->|Yes| E[Read average watts if available]
  D -->|No| F[Keep session without power]
  E --> G[Group by local start date]
  F --> G
  G --> H[Sort each day by start time]
  H --> I[Show each session alongside sleep and heart metrics]
  B -->|Empty| J[No workouts found]
  B -->|Query failed| K[Workouts unavailable]
```

A session crossing midnight belongs to the day it started. Each refresh replaces the list. Separate UUIDs remain separate, even when two apps export the same activity. A multisport workout saved as one HealthKit record appears once. No sessions means no evidence of training or rest.

Use the recorded duration and optional distance. Cycling power comes from the workout's average power statistic. The current import has no planned power target, so it cannot classify goal completion. These sessions stay in memory and do not enter the demo calculation.

## Workout intensity

```mermaid
flowchart TD
  A[Daily or matched workout] --> B[Read workout average and maximum HR]
  B --> C[Show available statistics on the card]
  C --> D[Open Zones]
  D --> E[Query heart samples linked to this workout]
  E --> Q{Multiple quantities in this sample?}
  Q -->|Yes| R[Expand series by sample UUID on iPhone]
  Q -->|No| V[Keep the original quantity]
  R --> W[Preserve explicit intervals and clip overlaps]
  V --> W
  W --> F[Exclude invalid readings and recorded pauses]
  F --> S{Swim below 80% coverage with 30-second gaps?}
  S -->|Yes| T[Try 50% coverage and gaps up to 90 seconds]
  S -->|No| G
  T --> G
  G[Estimate time between consecutive readings]
  D --> H[Load boundaries for this activity type from Keychain]
  H --> I{Configured?}
  I -->|No| J[Enter and save the first bpm of Z2 through Z5]
  I -->|Yes| K[Apply current boundaries]
  J --> K
  G --> K
  K --> L[Show covered time and distribution across five zones]
  L --> M{Consistent duration and sufficient coverage for the selected rule?}
  M -->|Yes| N[Show time-weighted mean zone, HR intensity and time in Z4–Z5]
  M -->|Yes| P[Multiply covered minutes by zone number and sum training load points]
  P --> Load[Display total training load in points]
  M -->|No| O[Keep zone breakdown without intensity or load]
```

Heart samples stay on the phone. A missing series leaves the workout and any summary statistics available. Earlier zone estimates inform training context.

## Recent training load

```mermaid
flowchart TD
  A[Load a week or save zones] --> B[Fetch workout history for the seven visible mornings]
  B --> C[Deduplicate by UUID and load current boundaries per sport]
  C --> D[Read linked HR in batches of up to three workouts]
  D --> E[Keep per-session points or missing status in memory]
  E --> F[For each morning, exclude sessions starting that day or later]
  F --> G[Compute prior 3, 7 and 28 day totals and coverage]
  F --> H[Compute four weekly totals preceding the recent seven days]
  G --> I[Show seven-day points or coverage status]
  H --> J{All five weeks observed and all sessions scored?}
  J -->|Yes| K[Compare recent points with the four-week mean]
  J -->|No| I
```

Each morning requires 35 earlier dates. The seven pages share one 41-day lookup. Sessions are grouped by local start date. A workout ending after the selected midnight is marked unscored. Different UUIDs remain distinct, including possible mirrored workouts. All calculations stay on the phone.

## Phase 5 · Optional morning check-in

```mermaid
flowchart TD
  Today[Current local date] --> Read[Read SecureStore entry]
  Read -->|Missing| Prompt[Offer check-in]
  Prompt -->|Skip and show the report| Skip[Store skipped status only]
  Prompt --> Form[Four ratings and optional note]
  Skip -->|Check in now| Form
  Form -->|Save| Store[Save one entry per local date]
  Read -->|Saved| Summary[Display ratings and note]
  Store --> Summary
  Summary -->|Edit today| Form
  Form -->|Confirm deletion| Prompt
  History[Earlier calendar date] --> Review[Read-only local summary if available]
```

A skip carries no ratings. Cancelling leaves the last stored state unchanged. This flow has no dependency on the demo server or HealthKit permissions.

## Phase 6 · Feedback by workout

```mermaid
flowchart TD
  Day[Selected local day] --> Sessions{Any recorded workouts?}
  Sessions -->|No| Done[No post-workout prompt]
  Sessions -->|Yes| ID[For each HealthKit workout UUID]
  ID --> Read[Look up feedback in SecureStore]
  Read -->|Missing| Prompt[Offer rating or skip]
  Prompt -->|Skip| Skip[Store skipped status only]
  Prompt -->|Check in| Rate[Rate workout satisfaction and difficulty against expectations]
  Read -->|Skipped| Skip
  Skip -->|Check in now| Rate
  Rate --> Save[Save both ratings, optional note and timestamps]
  Save --> Summary[Display under that workout]
  Read -->|Rated| Summary
  Summary -->|Edit| Rate
  Summary -->|Delete feedback| Prompt
```

The storage key uses the workout UUID, independently of its position in the list. A mirrored activity with a different UUID has its own check-in. No write is made to HealthKit. The response time may be later than the workout date. Skipped and unanswered sessions have no rating. Only version 2 responses contribute to satisfaction and difficulty statistics. Earlier feelings remain separate when ratings are added.

## Phase 7 · Similar mornings on iPhone

```mermaid
flowchart TD
  A[Selected date] --> B{Sleep and complete HRV window?}
  B -->|No| C[Explain missing data or refresh after sleep ends]
  B -->|Today selected| Auto[Prepare Daily summary after first render]
  Auto --> E
  Write[Save, edit or remove check-in] --> Auto
  B -->|Earlier date| D[Tap Find mornings like this one]
  D --> E[Read 365 days and extra history for prior baselines]
  E --> F[Require sleep and complete overnight HRV]
  F --> G[Compare relative HRV, morning resting HR and sleep]
  F --> Details[Start automatic refinement for the active search]
  Details --> H{Reference has complete 3D or 7D load?}
  Details -->|At least three reference readings| Q[Read overnight HR in batches]
  Q --> R[Compare Sleeping HR for nights with at least three readings]
  R -->|Before first expansion or on reopening| J
  F --> I[Compare ratings by the separate check-in cutoff]
  G --> J[Weight shared signals and rank by similarity]
  H -->|Yes| N[Score earlier sessions in background]
  N --> O[Require a shared load window and scale weight by coverage]
  O -->|Before first expansion or on reopening| J
  I --> J
  J --> K[Keep up to 20 scores of 75 or higher]
  K --> L[Show compact cards]
  K --> W[Read workout metadata in batches]
  W --> L
  W -->|Today| Counts[Group matched days by recorded workout count]
  K --> Stable[Use refined ranking or freeze initial dates after six seconds]
  Stable --> Pairs[Pair next-morning ratings and HRV separately]
  Stable --> Later[Count exact 3-day and 7-day changes separately]
  Later -->|Sharing enabled| LocalContext
  Counts --> Context[Choose by pair coverage or use all matches]
  Pairs --> Context
  Counts --> Eligible{Enough pairs for a headline or two HRV groups?}
  Pairs --> Eligible
  Eligible -->|Yes| SessionsDaily[Score all workouts on paired training dates]
  SessionsDaily --> BaselineDaily[Compare each complete day with its previous 42 days]
  BaselineDaily -->|At least 12 complete training days| Context
  K --> Prior[Freeze each prior 28-day HRV mean with at least 14 valid nights]
  Prior --> RelativeDaily[Compare both readings against the same earlier mean]
  Pairs --> RelativeDaily
  RelativeDaily --> FactDaily[Collect eligible HRV readings, direction counts and baseline coverage]
  Context --> FactDaily
  FactDaily --> DisplayDaily[Lead with next HRV deviation on full group coverage or mean change in ms otherwise]
  Context --> RestedDaily[Count in-range days and capture paired feeling-rested scores]
  RestedDaily --> RecoveryText[Show Daily recovery with at least three pairs per metric]
  FactDaily --> JointDaily[Intersect exact HRV and rating pairs per field]
  Context --> JointDaily
  JointDaily --> InternalDaily[Keep change and baseline counts separately on device]
  InternalDaily --> Eligibility[Assess report eligibility locally on demand]
  InternalDaily -->|Eligible shared change and rested pairs| RecoveryText
  Eligibility --> LocalContext[Assemble versioned context for the gated Daily report]
  RestedDaily --> Eligibility
  FeedbackFact --> Eligibility
  FactDaily --> RecoveryText
  W -->|Today| Ratings[Read feedback for matched workouts]
  Ratings -->|Three ratings across at least two dates| Score[Score rated workouts by intensity]
  Score -->|Eligible intensity group| FeedbackFact[Keep both answers per rated workout and their overlap]
  FeedbackFact --> DailyText[Lead Daily with training feedback]
  L -->|Expand| P[Show measurement differences and load same-day workout details]
  K --> M[Compute follow-up summaries separately]
```

Use the snapshot clock time for sleep and resting HR on each date. Resting HR samples must end by that time. A later reference check-in extends only the ratings window. Cap both at local noon. Training windows end at the start of each date. Missing optional features are omitted. No personal data reaches the demo BFF. See [ADR 5](../adr/0005-personalized-morning-similarity.md).

## Phase 8 · What happened next?

```mermaid
flowchart TD
  Matches[Ranked historical dates] --> Open[Expand What happened next?]
  Open --> HRV[Reuse overnight HRV history]
  Open --> RHR[Read resting HR locally for the matched period]
  Open --> Checkins[Read local morning scores in batches for eligible dates]
  Checkins --> Saved[Keep entries saved and last edited by local noon]
  Saved --> Join
  HRV --> Join[Pair each date with its exact local calendar offset]
  RHR --> Join
  Select[Choose 1, 3 or 7 days] --> Join
  Join --> Cutoff{Before the reference date?}
  Cutoff -->|No| Outside[Omit comparison outside the historical window]
  Cutoff -->|Yes| Pairs[Check both readings independently per metric]
  Pairs --> Scores[Keep exact dates and signed score changes per field]
  Scores --> Ratings[Count better, unchanged and worse per field with lower soreness as better]
  Ratings --> Rested[Summarize feeling rested from three pairs]
  Ratings --> Groups[Keep field evidence for load groups with three pairs]
  Groups --> LoadRested[Display feeling rested by load]
  Load[By load selected and load available] --> Groups
  Pairs --> Detail[Show dates, readings and signed differences]
  Pairs --> Complete[Keep complete HRV pairs with a pre-match baseline]
  Complete --> RelativeSummary[Average individual deviations with at least three eligible pairs]
  Pairs --> Mean[Average complete differences and display pair counts]
```

Morning ratings use the same fixed dates independently of heart readings. Each matched date contributes at most one pair per horizon. A strict majority determines the summary direction. Otherwise the summary reports mixed results. A lower soreness rating means less soreness. Missing or skipped entries never count as unchanged. Notes stay out of aggregate calculations.

Each difference equals the later reading minus the matched day's reading. Resting HR uses the latest daily estimate. HRV requires a sleep record and an eligible SDNN reading on both dates. Changing the horizon preserves the original ranking. A missing pair contributes neither zero nor an adjacent day's value. A resting HR query failure leaves HRV available.

## Training outcomes by workout count, intensity and load

```mermaid
flowchart TD
  A[Open What happened next on a fixed ranking] --> B[Filter workouts to matched local start dates and deduplicate UUIDs]
  B --> Count[By count · Group days by zero, one or multiple recorded sessions]
  Count --> Pairs[Pair HRV once per date regardless of intensity]
  Pairs --> Chart[Compare groups with at least three pairs and keep coverage in details]
  B --> C[Reuse cached intensity or read linked HR and apply current sport zones]
  C --> D[Group sessions by rounded mean zone]
  C -->|By load| Daily[Sum session points per matched date]
  Daily -->|Complete| Prior[Read the preceding 42 local dates per training day]
  Prior -->|At least 12 complete training days| Relative[Low, Typical or High by personal quartiles]
  Daily -->|Missing score or overnight session| Skip[Show excluded day counts in details]
  Prior -->|Too few days| Skip
  Daily -->|No recorded workout| Separate[Keep a separate group]
  Separate --> LoadPairs[Pair HRV once per classified date]
  Relative --> LoadPairs
  LoadPairs -->|+3 or +7 days| Chart
  LoadPairs -->|Next day with two groups of at least three pairs| HrvByLoad[Compare next-morning HRV with prior 28-day means, or ms for all groups if any baseline is missing]
  HrvByLoad -->|Tap group| PairedDates[Show mean change in ms, paired dates and readings]
  C --> L[Keep the first reason a session lacks intensity]
  L --> M[Keep diagnostic reasons internal]
  D --> E[Read saved satisfaction and difficulty by UUID]
  E --> F[Count saved v2 ratings per intensity and distinct rated dates]
  F --> N{At least 3 rated workouts across 2 or more days in one intensity group?}
  N -->|Yes| O[Highlight feedback above the tabs for the most rated eligible group]
  O --> P[Show remaining counts in details]
  N -->|No| Q[Show available counts only]
  D --> G[Assign one group to each matched day]
  G --> H[Keep mixed, unknown and no recorded workout days separate]
  H --> I[Use the exact paired HRV difference at the selected horizon]
  I --> J[Show mean change and paired day count]
  J --> K[Require at least three paired days per highlighted group]
  K --> R[Include eligible single intensities and days without recorded workouts]
  R -->|One group| S[Show one sentence]
  R -->|Multiple groups| T[Compare mean changes around zero with paired day counts]
```

Group Recovery with Easy and Very hard with Hard. A session on a mixed day still contributes its own rating. An overnight session or unknown intensity puts the day's HRV in Unclassified. Missing workout records leave activity unknown. Changing the horizon reuses the same session summaries. Ratings and follow-up measurements never enter similarity scoring.

## History and trends on iPhone

```mermaid
flowchart TD
  A[Week arrows, calendar or Today] --> B[Read 35 days of sleep and heart data and seven days of workouts]
  B --> C[Daily sleep, heart metrics and workouts]
  B --> R[Mean of the 28 dates before each day, at least 14 valid days per metric]
  R --> C
  B --> D[Reuse 35 days of heart metrics]
  D --> E{Trend range}
  E --> V[Read one year of Cardio Fitness estimates once per Trends visit]
  V --> Z[Latest estimate per local date with gaps]
  Z --> Y[Daily values or weekly averages for 1Y]
  Y --> K
  E -->|7D| F[Daily readings]
  E -->|30D, 90D or 1Y| G[Read earlier sleep, HRV and resting HR]
  G --> H[Combine by local day in memory]
  H -->|30D or 90D| F
  H -->|1Y| J[Weekly means and observed day counts]
  F --> P[Overlay the prior 28-day mean for each day or week]
  J --> P
  P --> K[Select a point across all charts]
  K -->|Open Daily within week| C
  K -->|Open Daily on an earlier date| B
```

VO₂ max shares the selected date and has no rolling baseline. The line bridges missing estimates without adding values or markers. A dated previous result can appear beside the daily chart.

The reference window for HRV and resting HR ends before the first displayed date of each point. Omit missing observations and incomplete HRV windows. The baseline never contributes to the observed min or max.

All ranges end on the final day of the displayed week. The annual view covers 365 dates. Each weekly mean uses available daily readings for that metric, including partial weeks at the edges. Exclude partial nights from weekly HRV means. Missing HRV and resting HR readings leave gaps in the daily series. The BFF receives no health samples.

[Long-term product vision and data flow](target-diagram.md)

## Report preview and personal memories

The expanded preview uses workout counts and eligible morning scores. Additional load history is limited to the optional comparison and cannot change the preview.

```mermaid
flowchart TD
  Dates[Fixed matches] --> Ratings[Rated sessions grouped by intensity]
  Dates --> Pairs[Exact follow-ups for the selected horizon]
  Ratings --> SessionFacts[Count rated days and both answers per unique session]
  SessionFacts --> Training[Select one workout observation with classified session coverage]
  Pairs --> Context
  Dates --> Counts[Recorded workout counts]
  Counts --> Context[Choose a group by coverage or use all matches]
  Context --> Coverage[Count in-range days and unpaired days in this group]
  Coverage -->|At least three complete pairs| Feeling[Shared feeling-rested observation with exact dates and scores]
  Context --> Heart[Eligible heart metrics ordered by coverage]
  Training --> Result[Keep up to three observations]
  Feeling --> Result
  Heart -->|HRV| Fact[Build the shared HRV observation for this context and horizon]
  Fact --> Joint[Intersect HRV and rating dates within the selected group and horizon]
  Coverage --> Joint
  Joint --> Internal[Keep joint counts internal without changing preview selection]
  Fact --> Result
  Heart -->|Resting HR| Result
  Result --> Preview[Show workout feedback and grouped recovery]
  Preview -->|Expand observation| Evidence[Show only contributing sessions or exact paired dates and values]
  Dates --> Personal[Matched check-ins and workout feedback with local notes]
  Personal --> Memories[Choose up to five documented experiences]
  Memories --> Cards[Show original notes and available next-morning changes]
  Cards -->|View day| Day[Expand ratings and reuse matched workout details]
  Preview -->|Explore comparisons| Analysis[All matched days and optional workout charts]
```

## v5.2 · Fictional report examples

```mermaid
flowchart LR
  Profiles[Two fictional profiles] --> Matches[Fixed earlier matches and next mornings]
  Matches --> Evidence[Session feedback and paired observations]
  Evidence --> Rules[Assess each observation separately]
  Rules --> Context[Report context v1 with source tokens]
  Profiles --> Context
  Matches --> Dates[Separate local date lookup]
  Context --> Output[Print fictional JSON with Bun]
```

See [ADR 0014](../adr/0014-report-context.md). This script runs separately from Daily.

## v5.3 · Archived writer comparisons

The [model trial](../experiments/ai/openai-trial.md) and [prompt comparison](../experiments/ai/openai-prompts.md) informed [ADR 0015](../adr/0015-report-writing.md). The offline fixtures remain available.

## v6.0 · Fictional note inputs

```mermaid
flowchart LR
  Fixtures[Fixed fictional matches and entries] --> Consent{AI reports enabled?}
  Consent -->|No| Stop[No writer input]
  Consent -->|Yes| V2[Build numerical context with optional notes]
  V2 --> Local[Keep date and workout lookups separate]
  V2 -->|No usable experience| Stop
  V2 -->|Context only| Trial[Build cited evidence]
  Trial --> Mock[Verify six inputs offline]
```

The [note trial](../experiments/ai/note-trial.md) ran separately from Daily.

## v6.0.3 · Mac pairing

```mermaid
flowchart LR
  CLI[Mac pairing command] -->|Replace pending code hash| DB[(Private SQLite)]
  Client[iPhone Mac connection] -->|HTTPS POST /v1/pair| Pair[Exchange code once]
  Pair -->|Consume valid code and store token hash| DB
  Pair -->|Return device token| Client
  Client -->|Save token by HTTPS origin| Vault[(iPhone Keychain)]
  Vault -->|Read on demand| Client
  Verify -->|401 removes local token| Vault
  Client -->|HTTPS GET /v1/device| Verify[Check bearer token]
  Verify --> DB
  Revoke[Mac revoke command] -->|Delete pending code and device hashes| DB
```

[Private pairing](../guide.md#private-bff-pairing-on-the-mac) runs separately from the demo. This flow carries no health records or report inputs.

## v6.0.4 · Private report endpoint

```mermaid
flowchart TD
  Client[Paired iPhone] -->|HTTPS POST /v1/reports| Enabled{Provider configured on the Mac?}
  Enabled -->|No| NotFound[404]
  Enabled -->|Yes| Auth{Valid device token?}
  Auth -->|No| Unauthorized[401]
  Auth -->|Yes| Scope{V2 schema, consent and today's evidence valid?}
  Scope -->|No| Invalid[422]
  Scope -->|Yes| Limit{Mac's current day, unused ID and budget?}
  Limit -->|Daily slot or monthly budget used| Quota[429]
  Limit -->|Request ID reused| Duplicate[409]
  Limit -->|Yes| Reserve[Reserve slot and estimated cost in SQLite]
  Reserve --> Writer[Send approved evidence to Sol]
  Writer -->|Failure or unknown usage| Unavailable[503 · keep outstanding reservation]
  Writer -->|Usage reported| Settle[Record usage and check draft structure]
  Settle -->|Invalid| Rejected[502 · local summary]
  Settle -->|Access revoked| Unauthorized
  Settle -->|Insufficient budget| Quota
  Settle -->|Allowed| Verify[Reserve verification and send evidence and draft to GPT-5.4 mini]
  Verify -->|Failure or unknown usage| Unavailable
  Verify -->|Usage reported| Filter[Record usage and check all verdicts and explicit quantities]
  Filter -->|Access revoked| Unauthorized
  Filter -->|Incomplete verdicts or missing context or history| Rejected
  Filter -->|Context and supported history| Report[200 · ID, match count and sentence arrays]
```

[The endpoint](../guide.md#private-report-endpoint) is off by default. Both calls disable response storage. One attempt can incur two charges. The Mac records content-free reasons for removed sentences and rejected drafts. SQLite never stores report content, prompts, notes or health data.

## v6.0.5 · Local report permissions

```mermaid
flowchart TD
  Panel[Settings · Mac connection · AI privacy] --> Choice{Share data with AI?}
  Choice -->|Yes| On[Reports, verification and note indexing]
  Choice -->|No| Off[Stop sharing and queue removal]
  Reset[Forget, revocation or new pairing] --> Off
```

[Privacy settings](../guide.md#ai-report-privacy-on-iphone) use a fresh Keychain choice per paired origin.

## v6.0.6 · Gated Daily report

```mermaid
flowchart TD
  Daily[Today in foreground] --> Local[Show local observations and controls]
  Daily --> Allowed{Live build, paired Mac and report permission?}
  Allowed -->|No| Local
  Allowed -->|Yes| Ready{Saved or skipped and same snapshot ready?}
  Ready -->|No| Local
  Ready -->|Yes| Context[Cached Daily groups, complete weekly load if available and permitted experiences]
  Context --> Cache{Outcome for this snapshot in memory?}
  Cache -->|Yes| Remembered[Reuse the narrative, rejection or limit notice]
  Cache -->|No| Attempt{Today's automatic attempt unanswered or manual request?}
  Attempt -->|No| Changed[Show latest saved version for today with time if available and offer manual update]
  Attempt -->|Yes| Marker[Save day, request ID and status in Keychain]
  Marker --> Private[HTTPS POST /v1/reports]
  Private -->|200 with current request ID, counts and permissions| Show[Show narrative with View local summary]
  Private -->|429| Limit[Limit notice above the local summary]
  Private -->|Other status or failed checks| Rejected[Verification notice above the local summary]
  Private -->|No response| Offline[Offline notice · retry with the same ID on the next open today]
  Private -->|401| Forget[Remove token and permissions · keep local summary]
  Show -->|Check-in edited| Changed
  Changed -->|Regenerate| Marker
```

The [session](../../deja-vu-app/src/recall/reportSession.ts) requires fresh live consent and sends `consent.verification` with the request envelope and V2 context. Live requests need `EXPO_PUBLIC_PRIVATE_REPORTS_ENABLED`, a private BFF address and an iOS build. Any BFF response ends automatic attempts for that day. Outcomes stay in memory for the same day, evidence and permissions. The loopback test uses fictional data and a simulated provider.

## v6.1 · Report history on iPhone

```mermaid
flowchart TD
  Current[Verified current report] --> Save{Writer metadata and encrypted save available?}
  Save -->|No| Unsaved[Display report with unsaved notice]
  Save -->|Yes| DB[(iPhone SQLCipher · version and limited evidence)]
  DB --> History[Settings · Report history]
  DB --> Daily[Daily · latest saved version for this day]
  Daily --> Sources[Open local Training or Recovery dates or one familiar morning]
  Sources --> Day[Current readings and entries for the selected date]
  History --> Ask{Unanswered version?}
  Daily --> Ask
  Ask -->|Yes| Choice[Useful, Not useful or Dismiss]
  Choice -->|One choice per version| DB
  History -->|Confirm one or all| Delete[Remove version, choice and linked evidence]
```

[History](../../deja-vu-app/src/history/ReportHistory.tsx) opens without requesting a report. A negative vote or dismissal drops the snapshot. From v9, the phone timestamps new Useful and Not useful votes on AI reports. Existing votes remain undated. Feedback stays on the phone.

## v6.2.4 · Local synchronization state

```mermaid
flowchart TD
  Open[Open encrypted history] --> Schema[Create or migrate to schema 2]
  Schema --> Reports[(Report versions and feedback)]
  Schema --> Queue[(Independent morning sync table)]
  Sync[Foreground, edit or consent change] --> Review{AI sharing enabled?}
  Review -->|Yes| Read{Read original entry}
  Review -->|No| Stop[No upload]

  Withdraw[Withdraw permission] --> Delete[Queue all vector deletions]
  Delete --> Queue
  Read -->|Read failed| Keep[Preserve existing state]
  Read -->|Eligible note| Active[Track UUID, day, save times and revisions]
  Read -->|Missing or ineligible| Remove[Keep only ID and deletion revision]
  Active --> Queue
  Remove --> Queue
  Queue --> Send[Send up to 16 changes over paired HTTPS]
  Send -->|Unconfirmed| Pending[Retry after reconnect and foreground]
  Send -->|HTTP 204| Ack{Acknowledged operation}
  Ack -->|Upsert| Advance[Advance only the acknowledged revision]
  Ack -->|Exact deletion| Forget[Remove pending deletion]
```

The [device adapter](../../deja-vu-app/src/history/device.ts) prepares storage lazily. Opening history does not read notes, import records or contact a provider.

## v6.2.5 · Optional private import endpoint

```mermaid
flowchart TD
  Batch[Paired HTTPS request] --> Gate{Memory endpoint enabled and authorized?}
  Gate -->|No| Reject[Reject]
  Gate -->|Yes| Mode{Batch}
  Mode -->|Delete IDs| Remove[Remove from Qdrant and wait]
  Mode -->|Approved notes| Read[Check revisions in Qdrant]
  Read -->|Already stored| Done[Confirm batch]
  Read -->|Pending| Budget[Reserve monthly budget]
  Budget --> Embed[OpenAI text-embedding-3-large · note text only]
  Embed --> Write[Check pairing and write vectors with opaque IDs and revisions]
  Write --> Done
  Remove --> Done
```

The [endpoint](../../deja-vu-bff/src/private/memory.ts) defaults to off. A failed operation leaves the phone responsible for retry. The Mac retains technical usage only.

## v6.3 · Note retrieval

```mermaid
flowchart TD
  Phone[Current indexed note and earlier eligible revisions] --> Mac[Paired HTTPS · /v1/recall]
  Mac --> Query[Qdrant · query by point ID with scoped allowlist]
  Query --> Resolve[iPhone checks up to five revisions and original entries]
  Resolve --> Judge[Mac sends only labeled note text to GPT-5.4 mini]
  Judge -->|First confirmed match| Source[Recheck original on device]
  Judge -->|No match or unavailable| Base[Keep base evidence]
```

## v6.5 · Daily integration

```mermaid
flowchart TD
  Session[Daily report session] --> Cache{Reuse an existing report?}
  Cache -->|In memory or eligible saved version| Display[Existing report without a new request]
  Cache -->|New request permitted| Note{Current morning note?}
  Cache -->|No request or saved report| Local[Local summary]
  Note -->|No| Base[Base report context]
  Note -->|Yes| Recall[Wait for sync and search within 10 seconds]
  Recall -->|No verified source or timeout| Base
  Recall -->|Verified source| Day[Read that day's readings, workouts, feedback and eligible next-morning ratings on iPhone]
  Day --> Memory[One optional experience outside group totals]
  Memory --> Report[Existing writer and sentence verifier]
  Base --> Report
  Report -->|Verified| Daily[Daily and local report history]
  Report -->|Failure| Local
  Report -->|Failed update with saved version| Display
```

## Current Daily reports

Stable uses [Railway](../adr/0022-railway-production-backend.md). Dev uses the Mac. The two environments have separate credentials and history.

```mermaid
flowchart TD
  subgraph Device["iPhone · before generation"]
    Inputs["HealthKit and eligible check-ins"] --> Rank["Rank earlier mornings by similarity, then shared evidence, then recency"]
    Rank --> Freeze["Freeze matches before looking up outcomes"]
    Freeze --> Stats["Count rated sessions, distinct days and exact follow-up pairs"]
    Stats --> Local["Offline summary and Explore"]
    Local --> Expand["Show both morning check-ins and workout feedback available before the reference date"]
    Stats --> Active{"Daily tab active?"}
    Active -->|No| Stop["Stop generation during the outgoing slide"]
    Active -->|Yes| Share{"Current AI consent and access?"}
    Share -->|No| Local
    Share -->|Yes| Recall["Optional verified note recall"]
  end
  subgraph Service["Bun BFF and OpenAI"]
    Recall -->|Approved report fields over HTTPS| Gate["Validate input, pairing and budget"]
    Gate --> Facts["Build allowed facts and identifiers"]
    Facts --> Writer["Writer selects a Training ID and drafts other sections"]
    Writer --> Check["Check schema and IDs, render Training in code and validate numbers"]
    Check --> Verify["Recheck access and budget. Verify supported sentences"]
  end
  subgraph After["iPhone · after response"]
    Verify -->|Accepted response| Guard["Check request, dates, consent and freshness"]
    Guard --> Split["Restore local dates and expand zero harder counts from ratings"]
    Split --> Choice["Compare local evidence against the draft and recent observations"]
    History["Saved sport and selected comparison from the previous five local days"] --> Choice
    Choice -->|Explicit load and HRV question| Response["Use the requested day 3 or 7 and check paired readings locally"]
    Response --> Enrich
    Sessions["Workout summaries, paired outputs and eligible feedback"] --> Choice
    Choice --> Joint["Compare difficulty at similar output. Include HR only for a qualifying contrast on the same pairs"]
    Choice --> Sequence["Compare changes in energy across disjoint sequences"]
    Joint --> Enrich
    Sequence --> Enrich
    Choice --> Enrich["After selecting a memory, summarize rated workouts and check the following morning once"]
    Enrich --> Display["Daily and encrypted local report history"]
    Split -->|Local enrichment times out or fails| Display
    Display --> Audit["Read the latest AI report for each of up to 14 dates"]
    Audit --> Topics["Count distinct sport and comparison combinations among reports with a known Training topic"]
    Audit --> Timing["Count recorded local completions, timeouts and errors"]
    Audit --> Extra["When both sections have sources, count reports where Recovery adds a date beyond Training"]
  end
  Verify -->|Rejected update| Fallback["Keep available saved report or local summary"]
```

The [writer](../../deja-vu-bff/src/private/structured.ts) can omit sections independently. In the current section format Training accepts at most one allowed fact ID. Free text in that slot fails validation. Recovery and the dated memory still need semantic verification. A planned session describes intent only. The optional [note retrieval path](#v63--note-retrieval) has its own eligibility checks.

The [local pass](../../deja-vu-app/src/recall/reportSession.ts) has three seconds. Without a permitted note it can compare recorded workouts. With a note it can also use relevant local topics, previous sports, personal baselines and dated memories. The new date mappings, paired workout measurements, follow-up check-ins and weekly profiles stay on the phone. Approved aggregate follow-ups still use the existing report contract. See [selection and limits](morning-report.md#current-evidence-rules).

## v8 · Training comparisons

```mermaid
flowchart TD
  Daily[Daily page] --> Index[Read a year of workout metadata once per page]
  Daily --> Rolling[Load points for the preceding seven days]
  Index --> Week[Last complete Monday–Sunday week with explicit dates]
  Week --> WeekGate{Every workout finished inside, two or more training days?}
  WeekGate -->|No| LoadRow[Load row with the 4-week average]
  WeekGate -->|Yes| Earlier[Compare with 50 earlier weeks]
  Earlier --> WeekRank[Time within 25%, days within two, sport mix overlap 70% or more. Rank by time, mix and daily pattern]
  WeekRank --> Weeks[Count all qualifying weeks and show up to five]
  Weeks --> Streak[Longest run of consecutive training days]
  Weeks --> Scored{Every session scored?}
  Scored -->|Yes| Load[Total load and points by sport for mixed weeks]
  Scored -->|No| Coverage[Count scored sessions and omit totals]
  Load --> Profile[Share of observed HR time in Z4–5 for scored sessions]
  Coverage -->|At least one score| Profile
  Weeks --> Follow[Following week duration and paired HRV, resting HR and energy]
  Index --> Card[Workout card]
  Card --> Candidates[Same sport, duration within 20%, no known setting conflict]
  Candidates --> Basis{Comparison basis}
  Basis -->|Ride with power| Power[Average watts within 12%]
  Basis -->|Run, walk or swim| Pace[Average pace within 10%]
  Basis -->|Other| Distance[Distance within 20%, or duration only]
  Power --> Rank[Add a small penalty for a different earlier session that day. Keep six]
  Pace --> Rank
  Distance --> Rank
  Rank --> Expanded[On expansion only, read linked HR and cycling power samples]
  Expanded --> Distribution[HR by thirds, recorded Z4–5 share and power sample spread]
  Rank --> Sheet[Workout sheet: HR trail among the shown matches]
  Sheet --> Context[Read feedback, HRV, daily resting HR and four morning ratings before the selected date]
```

Ranking uses only the workouts themselves. Average HR, check-ins and later mornings appear after selection and never change the order. An empty following week is unknown, not rest. [Matching](../../deja-vu-app/src/training/match.ts) and [context](../../deja-vu-app/src/training/readTraining.ts) are covered by [tests](../../deja-vu-app/src/training/__tests__/match.test.js) with fictional workouts.

## Local comparison coverage

```mermaid
flowchart TD
  Tap[Report coverage · Check the last 30 mornings] --> Health[Read sleep, HRV and workout metadata locally]
  Health --> Day[Replay each prior local date from oldest to newest]
  Day --> Earlier[Match on earlier sleep and HRV only]
  Earlier --> Pool[Keep only workouts completed before that date]
  Pool --> Compare[Allow three seconds per matched morning for local comparison]
  Ratings[Eligible workout ratings] --> Compare
  Compare -->|Completed| Totals[Count observations, paired ratings, HR alternatives, recurring topics and skipped repeats]
  Compare -->|Incomplete| Miss[Count timeouts and errors separately]
```

[Replay](../../deja-vu-app/src/settings/replay.ts) keeps counters in memory. It skips morning check-ins, notes and AI. It neither saves reports nor uploads history. [Fictional tests](../../deja-vu-app/src/settings/__tests__/replay.test.js) cover missing days, local dates across daylight saving, late sessions, cancellation and topic repetition.
