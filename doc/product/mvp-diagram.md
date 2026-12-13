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

[Long-term product vision and data flow](target-diagram.md)
