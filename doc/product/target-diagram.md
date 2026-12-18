# Déjà Vu · You've been here before

**Product vision** · The athlete can find a familiar situation, inspect why it matches and see what happened 1, 3 and 7 days later. The [current demo](mvp-diagram.md) covers the morning report with fictional data.

## Everyday use

The morning view should answer “Have I felt like this before? What did I do, and how did it go?” Before putting a number on the first screen, identify the decision it helps with. Keep the underlying measurements accessible.

- **Daily** gives a quick check-in, a short description of what stands out today and a way to open familiar mornings. Keep today's workouts and feedback easy to reach.
- **Déjà Vu report** recalls relevant experiences, what the athlete chose, how it felt and what changed the next morning. Include the number of comparable observations. If evidence is sparse, offer a specific dated example or say what is missing. Avoid ranking choices by unreliable averages.
- **Details and Trends** retain raw metrics, baseline differences, load, zones, longer follow-ups, score components and original notes. Show technical diagnostics on demand. Surface a data issue earlier when the athlete can act on it or it materially changes the interpretation.
- **Optional semantic search** can retrieve relevant approved notes through embeddings and Qdrant. Compute metrics and counts in code. The report should be useful before semantic search is enabled.

## From today's context to historical outcomes

Solid arrows show the proposed core flow. Dotted arrows show optional features. The placement of analytics on the BFF is provisional. The first HealthKit import stays on the phone.

```mermaid
flowchart TD
  subgraph Device["iPhone · React Native"]
    Sleep["AutoSleep or Apple Watch"] --> HK["HealthKit"]
    HK --> Clean["Select sources, merge intervals and flag gaps"]
    Clean --> Context["Sleep, HRV, resting heart rate and workouts"]
    Morning["Optional morning check-in"] --> Notes["Check-ins and notes"]
    HK --> Sessions["Zero or more workouts per day"]
    Sessions -.-> Feedback["Optional feedback per workout ID"]
    Feedback --> Notes
    Evening["Optional evening check-in"] --> Notes
    Events["Race dates and training breaks"]
  end

  Context --> Gate{"Approved for sync?"}
  Events --> Gate
  Notes -.-> Gate
  Gate -->|No| Local["Keep records on device"]
  Gate -->|Yes| Sync["Send approved fields over authenticated HTTPS"]

  subgraph Core["Bun BFF · Personal history"]
    Sync --> History[("Athlete records with dates and sources")]
    History --> Windows["Build daily and weekly summaries against personal baselines"]
    Windows --> Match["Rank past situations using only data available at the time"]
    Match --> Check{"Enough comparable cases?"}
    Check -->|No| Quiet["Skip the insight"]
    Check -->|Yes| Freeze["Fix the match set before looking at outcomes"]
    Freeze --> Follow["Group by recorded action and inspect days +1, +3 and +7"]
    History --> Follow
    Follow --> Stats["Calculate counts, changes and missing observations in code"]
    Stats --> Cards["Return structured results with source references"]
  end

  subgraph Optional["Optional semantic search · Separate opt-in"]
    History -.-> Queue["iPhone SQLite · Track approved changes and deletions"]
    Queue -.->|New or edited notes| Embed["Embed approved notes with OpenAI"]
    Queue -.->|Remove deleted records| Index
    Embed -.-> Index[("Qdrant · Filter by athlete and date")]
    Index -.-> Agent["Suggest similar experiences by record ID"]
  end
  Agent -.-> Recall["Resolve original records separately from ranked matches"]
  Recall -.-> Detail

  subgraph UI["React Native · Explore the evidence"]
    Cards --> Report["You've been here before"]
    Report --> Why["Why these matches?"]
    Report --> Next["What happened next?"]
    Why --> Detail["Inspect original dates, measurements and notes"]
    Next --> Detail
  end
```

## What can the athlete explore?

| Entry point | What makes two situations similar? | What happened next? |
| --- | --- | --- |
| Morning | Sleep, HRV and recent load | Compare training and rest days, then inspect recovery. |
| Workout | Sport, duration, intensity and session order | Compare power or pace, including runs after cycling. |
| Training block | Weekly volume, intensity distribution and recent changes | Inspect the next week of completed sessions. |
| Race preparation | Event distance, time to race and taper load | Follow the taper and open the recorded race result. |
| Comeback | Length of the break and training load before it | Trace the first week back. |
| Similar feelings | Optional notes about fatigue or pre-race nerves | Read the original notes alongside later sessions. |

## Optional check-ins

Morning and evening check-ins belong to the local day. Each workout has its own optional check-in linked by workout ID. Every prompt can be skipped independently. Skipping never blocks the report or the next check-in.

| Recorded workouts | Post-workout prompts | Interpretation |
| --- | --- | --- |
| None | None | Morning and evening remain available. Only explicit confirmation establishes a rest day. |
| One | One, labeled by sport and start time | Skipping leaves feedback unknown. |
| Two or more | One per distinct workout | Feedback for one session never fills in another. Repeated syncs preserve responses and skips. |

For example, after a tired morning, the athlete rates a ride as satisfying and harder than expected and skips feedback after a swim. Count one morning, two sessions and one response. Show “Satisfied with 1 of 1 rated workouts · 1 harder than expected · 1 unrated.” Keep evening feedback separate. Use only information available that morning to find matches. Later workouts and responses are outcomes.

## Example · What happened next?

After a short night, an athlete opens the morning report. The app finds comparable mornings and separates completed intervals, easier rides and recorded rest days. Tapping **+3 days** shows how HRV changed in each group. Tapping a row opens the underlying records.

Each horizon displays its own sample count. Missing workout data cannot establish rest. Missing follow-up measurements stay visible as gaps. If coverage is too sparse, omit the comparison. These observations describe the athlete's history without attributing cause, predicting performance or prescribing a workout.

## Planned storage and delivery

Follow the [release plan](../plan/roadmap.md#release-plan) and [storage decision](../adr/0018-sqlite-and-semantic-recall.md).

```mermaid
flowchart LR
  Phone[iPhone] -->|Approved inputs over HTTPS| BFF[Mac BFF]
  BFF -->|Pairing and technical usage only| ServerDB[(Mac SQLite)]
  BFF --> Writer[OpenAI]
  Writer --> BFF
  Phone --> Local[Show local summary immediately]
  BFF --> Validate{Valid, current and permitted?}
  Validate -->|No| Local
  Validate -->|Yes| Narrative[Show AI narrative]
  Narrative -->|View local summary| Local
  Narrative -->|Validated versions and feedback| LocalDB[(iPhone SQLite)]
```

## Optional feedback on future AI reports

```mermaid
flowchart LR
  Report[Generated daily report] --> Ask{Was this useful?}
  Ask -->|Useful| Saved[Private useful reports]
  Ask -->|Not useful| Negative[Separate negative vote]
  Ask -->|Dismiss| Hidden[Hide for this version · unrated]
  Saved -.-> Review[Review evidence and training permission]
  Review -.->|Approved examples only| Trial[Compare a fine-tuned writer with Sol]
```

See the [feedback plan](../plan/report-feedback.md). This flow is planned. Today's local summary has no feedback prompt.
