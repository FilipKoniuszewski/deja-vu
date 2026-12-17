# Déjà Vu · Context for a new agent

Read this for the product direction and reasons behind past choices. Start each session with [current state](current-state.md) and `git status -sb`. Check [AGENTS.md](../../AGENTS.md), the relevant implementation, tests and [decisions](../adr/) before editing. The working tree may contain a newer feature than the last commit. Current owner instructions and live project state take precedence over this snapshot.

## The question we are building around

**Have I felt like this before? What did I do, and how did it go?**

The owner is a triathlete who swims, cycles and runs. We are building a personal memory of training experiences for everyday use, with the polish of a commercial product. Months later, the athlete should be able to recall experiences they would otherwise have forgotten.

Imagine waking up tired after a short night, with lower HRV, two sessions yesterday and hard cycling intervals planned today. The athlete wants to find mornings like this, see what they actually did, how the sessions felt and how they felt the following morning. A planned session in this example is context for the question. Do not assume a training calendar integration exists.

HealthKit provides a physiological and training history from the start. Optional check-ins gradually add the athlete's own experience. The value of that layer depends on available comparable entries. Keep the product useful with zero entries. Describe associations and individual experiences with counts. Avoid predictions, causal claims, prescriptions and false precision.

Before adding a number, chart or interaction, ask what it helps the athlete understand or decide today. Then decide whether it belongs on Daily, in a short observation, behind a disclosure or outside the product.

## Working with the owner

- Discuss work in Polish. Write UI, code, comments, tests, documentation, diagrams and commits in English. Preserve the language of personal notes.
- Use small, independently testable steps. Explain the decision and trade-offs, what changed, where to see it on a physical iPhone, what was tested and whether a native rebuild is needed. Leave space for feedback between features.
- Exercise design and engineering judgment. Give an honest assessment of usefulness and suggest better options when appropriate. A question about the implementation is an opportunity to explain it.
- When asked to review screenshots, the owner often places them in Downloads or the app directory. Inspect only the relevant files. Keep screenshots, health records, credentials and local environment files out of Git.
- Preserve local changes. Commit and push when requested. Update [current state](current-state.md) after milestones, record architecture and scoring choices in ADRs, and keep [implemented Mermaid flows](../product/mvp-diagram.md) separate from the [target vision](../product/target-diagram.md).

## Product direction through Report v3.5

The aspiration is to meet roughly 80–90% of everyday needs on Daily in a few seconds. This is a design goal, not a measured usage statistic.

| Destination | What belongs there |
| --- | --- |
| Daily | Today's sleep, HRV, Sleeping HR, optional morning check-in, short report, easy access to workouts and feedback |
| Report | The most relevant historical experiences, training feedback and recovery observations, with counts |
| Explore similar mornings | Weekdays, dates, meaningful differences, individual sessions and supporting records |
| Optional analysis | By count, By intensity, By load, longer follow-ups and detailed comparisons |
| Trends | Longer-term physiological charts |
| Workout details | Session metrics, zones and feedback |

Keep useful evidence reachable. Avoid making the athlete interpret three charts before learning what happened. Resist adding another statistic while the main question remains unanswered.

### Fictional example of the eventual report

> **Déjà Vu · You've been here before**
> 12 similar mornings found
>
> You’ve had similar mornings after short sleep and two consecutive training days.
>
> **Training**
> You rated 5 of 7 hard sessions as harder than expected.
>
> **Recovery**
> After high-load days, you felt less rested the next morning in 4 of 6 comparisons. Across 5 paired readings, your HRV was 14 ms lower on average.
>
> **Something familiar**
> On Tuesday, March 17, you reported similar fatigue before cycling intervals. You finished the session and described it as unusually demanding.
>
> Explore similar mornings →

This illustrates the tone and hierarchy. The date, numbers and narrative are invented. Omit unsupported sections. Each observation needs its own denominator and supporting dates. A single dated example may help when there is too little evidence for a pattern. Identify it as one experience. Avoid repetitive filler and cherry-picking the largest change.

## Interface principles

Aim for a restrained, athletic, premium feel. WHOOP, Athlytic, Apple Health, Strava and Oura are references for quality. Keep Déjà Vu's own identity, existing mark without a wordmark or background, [palette](../../deja-vu-app/src/colors.ts), dark panels, typography and spacing. The cyclist background was intentionally removed.

- Use subtle separators, generous spacing and clear hierarchy. Morning notes have blue accents. Check-in chevrons stay neutral on all dates. Workout feedback has orange accents. Maintain legibility at larger text sizes and use accessible labels.
- Keep day swiping smooth. Preserve the selected date and scroll position across Daily and Trends. Keep existing content visible during refresh. Use the shared [Skeleton](../../deja-vu-app/src/Skeleton.tsx) when delayed content would move the layout. Respect reduced motion.
- Show a weekday with every historical date. Training routines vary by weekday. Show signed differences relative to the selected morning, including zero. Omit missing comparisons.
- Keep score breakdowns, match diagnostics, Data quality panels and technical HRV explanations out of everyday views. They were deliberately removed. Show actionable data issues when they materially affect interpretation. Data sources is available below Refresh data.
- Keep Training and The next morning concise on Daily. Expand only clipped text. Put supporting dates and sessions in Explore similar mornings.

## Current foundations

The sibling `../triathlon-coach` repository informed the stack and documentation style. Consult it if useful. Keep credentials server-side and never copy secrets into tracked files or mobile code.

- [Bun](../adr/0001-bun-as-the-runtime-and-toolchain.md) is the runtime and package manager. The app uses Expo, React Native, TypeScript and an iOS development build. See [setup](../../README.md).
- The [mobile BFF](../adr/0002-mobile-bff.md) serves fictional demo data. Real HealthKit reads, matching, check-ins and reports run on the phone without that server. Revisit consent, authentication, transport, scope and retention before sending any personal data off-device.
- [SecureStore](../adr/0003-morning-check-in-storage.md) holds morning entries by local date and workout feedback by workout UUID. Check-ins are optional. Missing, skipped and rated entries have different meanings.
- Keep calculations separate from React and HealthKit queries. Use feature-local `__tests__`. Run `bun install` in the relevant package when dependencies are missing.

### HealthKit and training

Daily includes sleep, HRV, Sleeping HR, Resting HR, personal comparisons, training load and workouts. The owner regularly uses AutoSleep. Read through Apple HealthKit, prefer eligible AutoSleep sleep records and fall back to one Apple source. Avoid double-counting overlaps. [Sleep-aligned heart metrics](../adr/0007-sleep-aligned-heart-metrics.md) use SDNN and heart rate during recorded sleep. Apple's daily Resting HR is separate from Sleeping HR.

Trends offers 7D, 30D, 90D and 1Y. HRV and Resting HR preserve gaps. VO₂ max connects irregular measured points and keeps their dates visible. Annual presentation uses weekly averages. The 90D layout has already received visual adjustments.

Workouts include activity, duration, available mean and maximum HR, estimated time in configurable sport-specific zones, intensity, load, available cycling power and feedback. Keep zone bars compact. Read [workout HR](../adr/0004-workout-heart-rate.md) and use the [Swift module](../adr/0006-swift-healthkit-series.md) for linked series. It improved historical HR coverage. Swimming has special coverage and estimation rules. Respect uncertainty. Current zone settings also apply to historical workouts.

A day can contain zero, one, two or more sessions. Deduplicate mirrored records. No workout found does not establish a rest day. Distinguish dates, sessions, rated sessions, paired measurements and confirmed experiences.

### Personal feedback

- Morning check-ins capture Energy, Muscle soreness, Motivation and Feeling rested on 1–5 scales plus an optional note. Keep the interaction skippable.
- Each workout can independently record satisfaction and difficulty relative to expectations. These dimensions were chosen because many things influence a simple before/after mood comparison. A small choice set helps keep ratings consistent over months.
- A missed response is unknown. A lower soreness rating means less soreness. Maintain the original meaning of each field.

### Similar mornings and follow-ups

Read [ADR 0005](../adr/0005-personalized-morning-similarity.md), [search](../../deja-vu-app/src/recall/search.ts) and [comparison logic](../../deja-vu-app/src/recall/compare.ts) for exact weights, missing-data handling and cutoffs. The local deterministic search ranks up to 20 dates from the preceding 365 days at 75/100 or higher. It considers sleep, physiology, earlier training, personal baselines, eligible subjective ratings and coverage. Opening Similar mornings starts background refinement for Sleeping HR and previous training. Keep dates fixed once exploration begins. See [ADR 0012](../adr/0012-hrv-recovery-context.md) for paired HRV context and [ADR 0013](../adr/0013-workout-feedback.md) for feedback eligibility. Thresholds remain provisional.

Use only information available at the time of each morning for matching. Subsequent workouts, feedback and recovery are outcomes. Preserve the same matches when changing horizons. Historical cards show historical values minus the selected reference values.

**What happened next?** compares each matched morning to exactly 1, 3 or 7 local calendar days later, strictly before the reference date. Respect daylight saving. Never substitute an adjacent measurement or zero. HRV and Resting HR can have different pair counts. Workouts are those on matched dates. Each date contributes at most one pair per metric and horizon.

### Reports through v3.5

- [Morning report](../../deja-vu-app/src/recall/morningReport.ts) summarizes workout counts and next-morning HRV direction. [Similar mornings](../../deja-vu-app/src/recall/SimilarMornings.tsx) loads details on expansion.
- [Training outcomes](../../deja-vu-app/src/recall/TrainingOutcomes.tsx) groups days by recorded session count, intensity or relative daily load. Respect mixed and unclassified cases. HRV observations require three paired days per group. One eligible group gets a sentence and multiple groups can share a zero-centered chart.
- [Relative daily load](../adr/0008-relative-daily-load.md) compares complete daily totals against the preceding 42 local days with at least 12 scored training days. Low, Typical and High describe the athlete's history. HR-based effort and that moving baseline can reflect changes over time. Do not infer adaptation from heart rate alone.
- [Workout observations](../../deja-vu-app/src/recall/trainingSummary.ts) require three v2 ratings across at least two dates within a group. The most rated eligible intensity group is used. A strict majority of harder-than-expected ratings takes precedence over satisfaction.
- [How you felt](../../deja-vu-app/src/recall/recovery.ts) compares both mornings' saved ratings, recorded and last edited by local noon. It works independently of HRV. Three complete pairs unlock a summary. A strict majority determines direction, otherwise report mixed results. By load shows feeling rested for each independently eligible group. Keep notes out of this calculation.
- [Report observations](../adr/0009-report-observations.md) select up to three observations. Tap one to see its supporting dates. **Explore comparisons** opens the detailed charts.
- [Something familiar](../adr/0010-familiar-mornings.md) shows up to five documented experiences. Keep individual notes separate from aggregate calculations.
- [Daily startup](../adr/0011-daily-report.md) reuses the initial search for today's short report and refreshes it after a check-in. Previous dates search on request.

## Next steps

**Keep the report feedback plan in scope.** [Sol and prompt C](../adr/0015-report-writing.md) are the reference for fictional trials. When AI reports reach Daily, offer [Useful, Not useful and Dismiss](../adr/0016-report-feedback.md). Save positive examples privately for review. Dismiss stays unrated. Follow the [fine-tuning plan](report-feedback.md) before considering a replacement model. Daily is currently local and collects no report ratings.

1. **Verify Daily on iPhone**. Measure cold launch and check-in latency, test switching tabs and confirm the selected date survives refresh. Check the memory carousel once eligible entries are available.
2. **Optional semantic recall**. Design data boundaries first. Approved notes about feeling drained after work and struggling with motivation may describe a similar experience in different words. Explore OpenAI embeddings and Qdrant for retrieving such notes alongside numerical matches.
3. **AI-assisted report**. Use verified observations and approved historical examples to write concise, grounded prose. The model must preserve counts, time windows and uncertainty. Every statement should be traceable. Keep the local report useful independently.

Possible later work includes deeper workout comparisons, training blocks, race preparation, comebacks, adaptation and season comparisons. These are ideas, not a current implementation request.

### Proposed future flow

Solid arrows represent the local analytical path. Dotted arrows indicate optional future integrations subject to privacy decisions.

```mermaid
flowchart TD
    Health[HealthKit] --> History[Personal history]
    Morning[Morning check-ins] --> History
    Feedback[Workout feedback] --> History
    History --> Match[Match using only information available that morning]
    Match --> Dates[Fixed historical mornings]
    Dates --> Training[Training and feedback]
    Dates --> Physical[Physiological recovery]
    Dates --> Subjective[Subjective recovery]
    Training --> Evidence[Verified observations and supporting dates]
    Physical --> Evidence
    Subjective --> Evidence
    Evidence --> Local[Local report]
    Notes[Approved notes] -.-> Embeddings[OpenAI embeddings]
    Embeddings -.-> Index[Qdrant]
    Index -.-> Recall[Relevant historical examples]
    Recall -.-> AI[Optional AI summary]
    Evidence -.-> AI
    AI -.-> Daily[Daily]
    Local --> Daily
    Daily --> Details[Explore supporting dates]
```

## Verification and handoff

For code changes run these in the relevant package.

```bash
TZ=Europe/Warsaw bun test
bun run typecheck
```

For app integration changes also run this from `deja-vu-app`.

```bash
CI=1 EXPO_OFFLINE=1 bun run expo export --platform ios --output-dir dist
```

Run `git diff --check` at the repository root. Bundle export cannot validate HealthKit behavior or visual quality. State what remains to be checked on the iPhone. Use the [roadmap](roadmap.md) and [current handoff](current-state.md) for the latest milestone and remaining checks.
