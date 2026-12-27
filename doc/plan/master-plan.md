# Deja Vu · Master plan

> **Have I felt like this before? What did I do, and how did it go?**

Everything else in the app supports these three questions. This page shows the target morning report and the major versions that lead to it. The agreed release steps live in the [roadmap](roadmap.md), and the full product vision lives in the [target diagram](../product/target-diagram.md).

---

## The target · Morning report on Daily

You wake up after a short night and two sessions yesterday, open Deja Vu, finish the check-in and read this in a few seconds:

> **Deja Vu · You've been here before**
>
> 12 similar mornings found
>
> You’ve had similar mornings after short sleep and two consecutive training days.
>
> **Training**
>
> Across 6 similar mornings, 5 of 7 rated workouts with a high average HR zone felt harder than expected.
>
> **Recovery**
>
> After high-load days, you felt less rested the next morning in 4 of 6 comparisons. Across 5 paired readings, your HRV was 14 ms lower on average.
>
> **Something familiar**
>
> On Tuesday, March 17, you mentioned fatigue and planned cycling intervals. You logged a ride and rated it “Harder than expected”. The next morning you rated energy 3/5.
>
> Explore similar mornings →

_A fictional example. Source: [morning-report.md](../product/morning-report.md)._

### Visual concept

```
┌─────────────────────────────────────────┐
│  MORNING REPORT                      ✨  │
│                                         │
│  Deja Vu · You've been here before      │
│  12 similar mornings found              │
│                                         │
│  Similar mornings after short sleep     │
│  and two consecutive training days.     │
│                                         │
│ ─────────────────────────────────────── │
│  TRAINING                            ›  │
│  Across 6 similar mornings, 5 of 7      │
│  rated workouts with a high average     │
│  HR zone felt harder than expected.     │
│                                         │
│ ─────────────────────────────────────── │
│  RECOVERY                            ›  │
│  After high-load days you felt less     │
│  rested the next morning in 4 of 6      │
│  comparisons. HRV was 14 ms lower on    │
│  average across 5 paired readings.      │
│                                         │
│ ─────────────────────────────────────── │
│  SOMETHING FAMILIAR                  ›  │
│  ┃ Tue, 17 March · one experience       │
│  ┃ You mentioned fatigue and planned    │
│  ┃ cycling intervals. You logged a ride │
│  ┃ and rated it “Harder than expected”. │
│  ┃ Next morning energy was 3/5.         │
│                                         │
│ ─────────────────────────────────────── │
│  View local summary                  ⌄  │
│  Explore similar mornings            ›  │
└─────────────────────────────────────────┘
       👍 Useful    👎 Not useful    Dismiss
```

- **✨** marks AI text. Without AI consent, or when generation fails, the local summary fills the same places.
- **›** on a section opens the days, workouts and notes behind it.
- **Something familiar** is one dated experience, labeled as such, from the familiar mornings in Explore or from Qdrant.
- A section without evidence is omitted. Every number keeps its own denominator.

### Building blocks

| Part                         | What it answers                | Source                                      | Today                                                     |
| ---------------------------- | ------------------------------ | ------------------------------------------- | --------------------------------------------------------- |
| **Similar mornings found**   | How much history matches       | Physiological matching on the phone         | ✅ On Daily                                               |
| **Context sentence**         | Why these mornings are similar | Matching criteria                           | 🟡 Inside the AI prose only                               |
| **Training**                 | What I did and how it felt     | Workout feedback, count, intensity and load | ✅ Local row · 🟡 merged into AI prose                    |
| **Recovery**                 | How it went the next morning   | Check-in ratings, HRV and resting HR        | ✅ “The next morning” row                                 |
| **Something familiar**       | One concrete past experience   | Notes, Qdrant and verified recall           | 🟡 Cards in Explore, one recalled day inside the AI prose |
| **Explore similar mornings** | Proof and details              | Dates, comparisons and trends               | ✅                                                        |

### Who does what

- **Algorithm:** finds similar situations, using only data available that morning.
- **Calculations:** produce every number, count and date on the phone.
- **Qdrant:** finds experiences by the meaning of approved notes.
- **AI:** selects and phrases what matters. It never computes statistics or establishes facts on its own.

---

## Versions

| Version   | Theme                                             | Status                             |
| --------- | ------------------------------------------------- | ---------------------------------- |
| **v1–v2** | HealthKit foundation and similar mornings         | ✅                                 |
| **v3**    | Automatic observations · the first Deja Vu report | ✅                                 |
| **v4**    | Recovery · how you felt and what your body did    | ✅                                 |
| **v5**    | Morning report on Daily                           | ✅                                 |
| **v6**    | Private AI reports and semantic memory            | ✅ Scope closed · device follow-up |
| **v7**    | The complete target report                        | ✅ Scope closed · device follow-up |
| **v8**    | Beyond the morning                                | ✅ Released on Stable              |
| **v9**    | Better matches and report review                  | ✅ Released on Stable              |
| **v10**   | Reports anywhere                                  | 💡 Proposal                        |

✅ done · 🟡 in progress · 💡 not agreed yet, so scope and order can change

### v1–v2 · Foundation ✅

- Sleep, HRV, resting and sleeping heart rate, and workouts from HealthKit.
- Workout heart rate zones, intensity, relative load and weekly load.
- Rolling 28-day personal baselines.
- Morning and per-workout check-ins.
- Similar mornings across 365 days, with what happened 1, 3 and 7 days later.
- Comparisons by workout count, intensity and load.

### v3 · The first Deja Vu report ✅

- Automatic choice of up to three observations, favoring personal experience.
- Report placed above the details under **What happened next?**, with comparisons collapsed under **Explore comparisons**.
- A source date behind every result.

### v4 · Recovery ✅

- How you felt the next morning: energy, soreness, motivation and feeling rested.
- HRV and resting HR changes, using paired readings on the same dates.
- **Something familiar:** concrete past mornings chosen locally.

### v5 · Morning report on Daily ✅

- Short report on Daily with **Training** and **The next morning**.
- Evidence rules: separate counts for days, workouts and paired readings, and honest handling of sparse data.
- Fictional report trials and the choice of Sol as the writer.

### v6 · Private AI reports and semantic memory ✅

- **v6.0–6.1:** Sol writes and GPT-5.4 mini verifies through the Mac BFF. Report history and votes are saved on the iPhone.
- **v6.2–6.3:** notes are embedded and stored in Qdrant, kept in sync, and searched with mini verification.
- **v6.4–6.5:** reports compared with and without recall, then one verified past experience added to Daily.
- Scope closed on 19 December 2026. See the [milestone review](roadmap.md#v6-milestone-review) for device checks still open.

### v7 · The complete target report ✅

Scope closed through v7.5 on 19 December 2026. See the [review and device checks](roadmap.md#v7-milestone-review).

- **Report structure:** the writer drafts context, **Recovery** and **Something familiar**. The backend renders **Training** from a selected fact. The phone can add local comparisons. Leave out any section without evidence.
- **Something familiar on Daily:** the AI receives the same locally chosen familiar mornings shown in Explore, including workouts without notes, alongside the Qdrant recall. Daily shows one dated experience, clearly marked as a single memory.
- **Proof on tap:** Training and Recovery open the supporting dates grouped by section. Something familiar opens the chosen morning.
- **Longer follow-ups:** 3- and 7-day outcomes in the report when coverage allows.
- **Calm UI:** key numbers lead and technical detail lives in Explore. Match refinement becomes automatic.

### v8 · Beyond the morning

The [workout and week comparisons](../product/mvp-diagram.md#v8--training-comparisons) run locally. Race preparation and comeback scenarios remain proposals.

- **Workout:** similar sessions by sport, setting, duration, available watts, pace or distance and order, such as a run after cycling.
- **Training block:** weekly volume and intensity, then the following week.
- **Race preparation:** time to race and taper, then the recorded result.
- **Comeback:** length of the break and the first week back.
- **New context:** an evening check-in, race dates and training breaks.

### v9 · Better matches and report review

See the [v9 release and verification](roadmap.md#v9-milestone-review).

- Prefer more shared measurements on an exact score tie. Show workout difficulty and satisfaction together in Explore and summarize multiple rated sessions in a dated memory.
- Check [Training topic variety](roadmap.md#v9-milestone-review) independently of usefulness. Record when the athlete explicitly rates an AI report on the phone. Keep older votes in history.
- Defer personalization until the athlete has deliberately rated and reviewed a range of examples. Training on personal examples requires [separate opt-in](report-feedback.md).
- Keep GPT-5.4 mini for sentence checks after the [local verifier comparison](../experiments/ai/sentence-verifiers.md). Evaluate any future writer separately against Sol.
- Switch only when accuracy holds and the result is more useful or cheaper.

### v10 · Reports anywhere 💡

Production reports already use [Railway](../adr/0022-railway-production-backend.md) over HTTPS. Only Dev relies on the Mac. The proposed follow-up is to review retention and deletion across the iPhone, BFF and Qdrant.

---

## Why it gets better with time

| Time in use | What Deja Vu can remember                                      |
| ----------- | -------------------------------------------------------------- |
| Day one     | Physiological similarities and training history from HealthKit |
| 1 month     | First observations about how you felt                          |
| 3 months    | Repeated responses to different loads                          |
| 6 months    | Comparisons between training periods                           |
| 12 months   | Preparations, adaptation and recovery across a season          |

**It remembers what you will have forgotten after a few months.**

## Rules for every version

- Daily stays compact, accessible and useful offline.
- Later outcomes never influence matching.
- Missing data stays visible. A missing workout does not count as rest.
- No causal claims, predictions or training advice. The decision stays with the athlete.
- Personal data leaves the phone only through **Share data with AI**. Anything beyond that requires explicit consent.
