# Data flow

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

A past morning qualifies when HRV is within 5 ms and sleep duration is within 30 minutes of today's values. Divide each absolute difference by its threshold and add the two results. Lower scores rank first. The more recent morning wins a tie. Rest days count toward similar mornings but do not enter the workout total.

## Phase 2 · Local sleep history

```mermaid
flowchart TD
  A[AutoSleep] -->|Write with permission| H[(HealthKit)]
  W[Apple Watch] --> H
  R[Déjà Vu on iOS] -->|Request sleep read access| H
  H -->|Intervals and sources| S[Group asleep samples by source and wake date]
  S --> M[Merge overlaps and select the longest block per source]
  M --> P[Prefer AutoSleep then one Apple source]
  P --> V[Display sleep duration and source on device]
  H -->|No available samples| N[Show missing data]
```

Each row uses the current device time zone and covers 6 pm on the previous day through noon on the wake date, capped at the time of refresh. The latest row can be partial. These windows assume overnight sleep and may miss shift work or daytime sleep.

Count unspecified, core, deep and REM intervals. Ignore awake and in-bed entries. Merge overlaps within a source and split blocks at gaps longer than 90 minutes. Gaps never count as sleep. Use the longest block by time asleep. Identify AutoSleep by name or bundle ID, then fall back to an Apple bundle ID. Within the same priority, prefer the longest block. This heuristic can select a partial AutoSleep record over a longer Apple record. Show missing data if neither is available.

## Phase 3 · Heart metrics on the device

```mermaid
flowchart TD
  A[Read health data or refresh] --> B[Request read access to Apple Health]
  B --> C[Sleep by wake date]
  B --> D[SDNN samples in milliseconds]
  B --> E[Resting heart rate samples in bpm]
  D --> F[Local midnight to 6 am]
  E --> G[Local calendar day]
  F --> H[Mean and count from one source]
  G --> I[Latest reading from one source]
  C --> J[Join independently by local date]
  H --> J
  I --> J
  J --> K[Display seven days in memory on iPhone]
```

All three queries share a refresh time. A failed query leaves the other results available. Heart readings use their local start date. Each metric independently prefers an Apple source, then the source with the most valid readings, breaking ties by bundle ID. Nonpositive or nonfinite values are excluded. Round only the final displayed values.

The HRV window includes midnight and excludes 6 am. Before 6 am, the value is partial. This fixed window can include awake periods. Resting heart rate can change during the day. Keep these daily summaries out of historical morning matching until a common cutoff is defined.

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
  E --> F[Exclude invalid readings, recorded pauses and gaps over 30 seconds]
  F --> G[Estimate time between consecutive readings]
  D --> H[Load boundaries for this activity type from Keychain]
  H --> I{Configured?}
  I -->|No| J[Enter and save the first bpm of Z2 through Z5]
  I -->|Yes| K[Apply current boundaries]
  J --> K
  G --> K
  K --> L[Show covered time and distribution across five zones]
  L --> M{Consistent duration and coverage at least 80%?}
  M -->|Yes| N[Show time-weighted mean zone, HR intensity and time in Z4–Z5]
  M -->|Yes| P[Multiply covered minutes by zone number and sum training load points]
  P --> Q[Display total training load in points]
  M -->|No| O[Keep zone breakdown without intensity or load]
```

Heart samples stay on the phone. A missing series leaves the workout and any summary statistics available. Zone estimates do not affect morning similarity.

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
  Prompt -->|Skip for today| Skip[Store skipped status only]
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
  B -->|No| C[Explain missing data or wait until 6 am]
  B -->|Yes| D[Tap Find similar mornings]
  D --> E[Read prior 365 days of sleep and HRV locally]
  E --> F[Exclude dates missing either measurement]
  F --> G[Apply both absolute limits]
  G --> H[Sort by normalized differences then recency]
  H --> I[Show coverage, matched dates and signed differences]
  I --> J[Load workouts for displayed matches]
  J --> K[Show sessions by local start time or mark missing data]
```

The reference date is excluded. Historical sleep is clipped at the same local refresh time as the reference morning, capped at noon. HRV uses the midnight to 6 am window. A single valid HRV sample is sufficient. Limits follow the demo and still need evaluation. Check-ins, resting heart rate and workout outcomes do not influence ranking. Refreshing the seven-day panel clears results. The optional BFF demo receives no personal data.

## Phase 8 · What happened next?

```mermaid
flowchart TD
  Matches[Ranked historical dates] --> Open[Expand What happened next?]
  Open --> HRV[Reuse overnight HRV history]
  Open --> RHR[Read resting HR locally for the matched period]
  HRV --> Join[Pair each date with its exact local calendar offset]
  RHR --> Join
  Select[Choose 1, 3 or 7 days] --> Join
  Join --> Cutoff{Before the reference date?}
  Cutoff -->|No| Outside[Mark outside the historical window]
  Cutoff -->|Yes| Pairs[Check both readings independently per metric]
  Pairs --> Detail[Show dates, readings and signed differences]
  Pairs --> Mean[Average complete differences and display pair counts]
```

Each difference equals the later reading minus the matched day's reading. Resting HR uses the latest daily estimate. HRV uses the midnight to 6 am mean. Follow-up sleep data is optional. Only matched dates need both sleep and HRV. Changing the horizon preserves the original ranking. A missing pair contributes neither zero nor an adjacent day's value. A resting HR query failure leaves HRV available.

## History and trends on iPhone

```mermaid
flowchart TD
  A[Week arrows, calendar or Today] --> B[Read 35 days of sleep and heart data and seven days of workouts]
  B --> C[Daily sleep, heart metrics and workouts]
  B --> R[Mean of the 28 dates before each day, at least 14 valid days per metric]
  R --> C
  B --> D[Reuse 35 days of heart metrics]
  D --> E{Trend range}
  E -->|7D| F[Daily readings]
  E -->|30D, 90D or 1Y| G[Read earlier HRV and resting HR only]
  G --> H[Combine by local day in memory]
  H -->|30D| F
  H -->|90D| I[Daily readings and trailing seven-day mean]
  H -->|1Y| J[Weekly means and observed day counts]
  F --> P[Overlay the prior 28-day mean for each day or week]
  I --> P
  J --> P
  P --> K[Select a point across both charts]
  K -->|Open Daily within week| C
  K -->|Open Daily on an earlier date| B
```

The reference window ends before the first displayed date of each point. Omit missing observations and incomplete HRV windows. The baseline never contributes to the observed min or max.

All ranges end on the final day of the displayed week. The annual view covers 365 dates. Each weekly mean uses available daily readings for that metric, including partial weeks at the edges. Missing readings leave gaps in the daily series and interrupt the rolling mean. The BFF receives no health samples.

[Long-term product vision and data flow](target-diagram.md)
