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

## Phase 2 · Planned sleep import on iPhone

```mermaid
flowchart TD
  A[AutoSleep] -->|Write with permission| H[(HealthKit)]
  W[Apple Watch] --> H
  R[Déjà Vu on iOS] -->|Request sleep read access| H
  H -->|Intervals and sources| S[Select one source per night]
  S --> M[Merge overlapping sleep intervals]
  M --> V[Display sleep duration and source on device]
  H -->|No available samples| N[Show missing data]
```

[Long-term product vision and data flow](target-diagram.md)
