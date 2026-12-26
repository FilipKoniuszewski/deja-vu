# Deja Vu · You've been here before

**Product vision** · The athlete can find a familiar situation, inspect why it matches and see what happened 1, 3 and 7 days later. The [implemented data flow](mvp-diagram.md) shows what the iPhone app and BFF do today.

Daily supports independent report sections, source dates and a dated example. See the [current report flow](mvp-diagram.md#current-daily-reports) for the boundary between verified text and local comparisons.

## Everyday use

The morning view should answer “Have I felt like this before? What did I do, and how did it go?” Before putting a number on the first screen, identify the decision it helps with. Keep the underlying measurements accessible.

- **Daily** gives a quick check-in, a short description of what stands out today and a way to open familiar mornings. Keep today's workouts and feedback easy to reach.
- **Deja Vu report** recalls relevant experiences, what the athlete chose, how it felt and what changed the next morning. Include the number of comparable observations. If evidence is sparse, offer a specific dated example or say what is missing. Avoid ranking choices by unreliable averages.
- **Details and Trends** retain raw metrics, baseline differences, load, zones, longer follow-ups, score components and original notes. Show technical diagnostics on demand. Surface a data issue earlier when the athlete can act on it or it materially changes the interpretation.
- **Optional semantic search** can retrieve relevant approved notes through embeddings and Qdrant. Compute metrics and counts in code. The report should be useful before semantic search is enabled.

## From today's context to historical outcomes

Solid arrows show the core flow, which is implemented up to the AI narrative. Dotted arrows show optional or planned features. Semantic recall is implemented as an optional step. Physiological matching and statistics stay on the phone. [Semantic recall](../adr/0021-morning-note-embeddings.md) uses the same **Share data with AI** choice as reports. The BFF relays permitted evidence and stores only pairing and usage records ([ADR 0018](../adr/0018-sqlite-and-semantic-recall.md), [ADR 0019](../adr/0019-private-ai-reports.md)).

```mermaid
flowchart TD
  subgraph Device["iPhone · React Native"]
    Sleep["AutoSleep or Apple Watch"] --> HK["HealthKit"]
    HK --> Clean["Select sources, merge intervals and flag gaps"]
    Clean --> Context["Sleep, HRV, resting heart rate and workouts"]
    HK --> Sessions["Zero or more workouts per day"]
    Morning["Optional morning check-in"] --> Notes["Check-ins and notes in Keychain"]
    Sessions -.-> Feedback["Optional feedback per workout ID"]
    Feedback --> Notes
    Evening["Optional evening check-in"] -.-> Notes
    Events["Race dates and training breaks"] -.-> Context
    Context --> Match["Rank past situations using only data available at the time"]
    Notes --> Match
    Match --> Check{"Enough comparable cases?"}
    Check -->|No| Sparse["Offer a dated example or say what is missing"]
    Check -->|Yes| Freeze["Fix the match set before looking at outcomes"]
    Freeze --> Follow["Group by recorded action and inspect days +1, +3 and +7"]
    Follow --> Stats["Calculate counts, changes and missing observations in code"]
    Stats --> Local["Local summary"]
    Stats --> Gate{"AI reports permitted?"}
    Notes -->|Included with AI sharing| Gate
    History[("iPhone SQLite · report versions, feedback and sync state")]
  end

  subgraph Mac["Bun BFF · Railway for Stable, Mac for Dev"]
    Gate -->|Yes · HTTPS with device token| Writer["Check evidence, reserve budget and call Sol"]
    Writer -->|Usage without content| Usage[("Backend SQLite · pairing and usage")]
    Writer --> Render["Validate selected facts and render Training in code"]
    Render --> Verify["Check access and budget, then verify sentences with GPT-5.4 mini"]
    Verify -->|Usage without content| Usage
    Verify --> Supported{"Valid verified report?"}
  end
  Gate -->|No| Local
  Supported -->|No| Local
  Supported -->|Yes| Narrative["AI narrative with View local summary"]
  Narrative --> Enrich["iPhone · Local comparisons and dated evidence"]
  Enrich --> History

  subgraph Optional["Semantic recall · Covered by AI sharing"]
    Notes -.->|Eligible morning text only| Embed["BFF · OpenAI text-embedding-3-large"]
    History -.->|Pending revisions| Embed
    Embed -.->|Vectors and opaque IDs via BFF| Index[("Qdrant Cloud · Deja Vu")]
    History -.->|Delete by opaque ID via BFF| Index
    Index -.-> Resolve["iPhone · Check original notes, revisions and morning cutoffs"]
    Resolve -.->|Reference and up to five permitted notes| Mini["BFF · GPT-5.4 mini checks meaning"]
    Mini -.->|Confirmed match only| Experience["iPhone · Attach eligible context and outcomes"]
  end
  Experience -.-> Gate

  subgraph UI["React Native · Explore the evidence"]
    Local --> Report["You've been here before"]
    Enrich --> Report
    Report --> Why["Why these matches?"]
    Report --> Next["What happened next?"]
    Why --> Detail["Inspect original dates, measurements and notes"]
    Next --> Detail
  end
```

## What can the athlete explore?

| Entry point      | What makes two situations similar?                       | What happened next?                                    |
| ---------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| Morning          | Sleep, HRV and recent load                               | Compare training and rest days, then inspect recovery. |
| Workout          | Sport, duration, intensity and session order             | Compare power or pace, including runs after cycling.   |
| Training block   | Weekly volume, intensity distribution and recent changes | Inspect the next week of completed sessions.           |
| Race preparation | Event distance, time to race and taper load              | Follow the taper and open the recorded race result.    |
| Comeback         | Length of the break and training load before it          | Trace the first week back.                             |
| Similar feelings | Optional notes about fatigue or pre-race nerves          | Read the original notes alongside later sessions.      |

## Optional check-ins

Morning and evening check-ins belong to the local day. Each workout has its own optional check-in linked by workout ID. Every prompt can be skipped independently. Skipping never blocks the report or the next check-in.

| Recorded workouts | Post-workout prompts                 | Interpretation                                                                                |
| ----------------- | ------------------------------------ | --------------------------------------------------------------------------------------------- |
| None              | None                                 | Morning and evening remain available. Only explicit confirmation establishes a rest day.      |
| One               | One, labeled by sport and start time | Skipping leaves feedback unknown.                                                             |
| Two or more       | One per distinct workout             | Feedback for one session never fills in another. Repeated syncs preserve responses and skips. |

For example, after a tired morning, the athlete rates a ride as satisfying and harder than expected and skips feedback after a swim. Count one morning, two sessions and one response. Show “Satisfied with 1 of 1 rated workouts · 1 harder than expected · 1 unrated.” Keep evening feedback separate. Use only information available that morning to find matches. Later workouts and responses are outcomes.

## Example · What happened next?

After a short night, an athlete opens the morning report. The app finds comparable mornings and separates completed intervals, easier rides and recorded rest days. Tapping **+3 days** shows how HRV changed in each group. Tapping a row opens the underlying records.

Each horizon displays its own sample count. Missing workout data cannot establish rest. Missing follow-up measurements stay visible as gaps. If coverage is too sparse, omit the comparison. These observations describe the athlete's history without attributing cause, predicting performance or prescribing a workout.

## Storage and delivery

Follow the [release plan](../plan/roadmap.md#release-plan) and [storage decision](../adr/0018-sqlite-and-semantic-recall.md).

```mermaid
flowchart LR
  Phone[iPhone] -->|Approved inputs over HTTPS| BFF[Bun BFF on Railway or Dev Mac]
  BFF -->|Pairing and technical usage only| ServerDB[(Backend SQLite)]
  BFF --> Writer[OpenAI · Sol then GPT-5.4 mini]
  Writer --> BFF
  BFF -->|Note text for embeddings| Embed[OpenAI · text-embedding-3-large]
  Embed -->|Vectors| BFF
  BFF -->|Vectors with opaque IDs and revisions| Index[(Qdrant Cloud)]
  Index -->|Candidate IDs| BFF
  Phone --> Local[Show local summary after check-in or skip]
  BFF --> Validate{Valid, current and permitted?}
  Validate -->|No| Local
  Validate -->|Yes| Narrative[Show AI narrative]
  Narrative -->|View local summary| Local
  Narrative -->|Validated versions and feedback| LocalDB[(iPhone SQLite)]
```

## Optional feedback and future trials

```mermaid
flowchart LR
  Report[Generated daily report] --> Ask{Was this useful?}
  Ask -->|Useful| Saved[Private useful reports]
  Ask -->|Not useful| Negative[Separate negative vote]
  Ask -->|Dismiss| Hidden[Hide for this version · unrated]
  Saved -.-> Review[Review evidence and training permission]
  Review -.->|Approved examples only| Trial[Compare a fine-tuned writer with Sol]
```

See the [feedback plan](../plan/report-feedback.md). Local voting is implemented. Review, export and training remain future work. Today's local summary has no feedback prompt.
