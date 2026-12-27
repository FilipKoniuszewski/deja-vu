# Working context

Start with the [handoff](current-state.md) and [working agreements](../../AGENTS.md). Use the [README](../../README.md) for setup and current behavior, the [implemented flow](../product/mvp-diagram.md) for data paths and the [roadmap](../plan/roadmap.md) for future work.

## What Filip wants to remember

Filip swims, cycles and runs. Imagine waking up tired after short sleep and two workouts yesterday, with hard cycling intervals in mind. In a few seconds, Daily should help him recognize a familiar morning, recall what he actually did and see how it felt. A planned workout is context for that question. There is no training calendar integration.

HealthKit makes the first visit useful. Optional ratings and notes add personal experience over time. Give a clear count when there is too little evidence for a pattern. A missing workout cannot establish rest.

See the [original fictional report](../product/morning-report.md) for the intended balance of training feedback, recovery and a specific memory. Use it when reviewing changes to Daily.

## Where information belongs

- Center **Daily / Trends** across the screen, with equal space on both sides. Keep the tabs and Settings gear below the iOS status bar as the logo fades on scroll.
- **Daily** gives a short answer. Today leads with the morning report card, which asks for the check-in first. Earlier days read as Morning → Training → Next morning. Highlight one useful contrast the athlete might miss. Avoid repeating nearby measurements. Keep the existing dark panels, neutral check-in chevrons, blue morning notes and orange workout feedback.
- **Explore similar mornings** holds weekdays, dates, signed differences, workouts and personal memories. Keep comparisons relative to the selected morning, including zero. Keep the selected dates stable while exploring.
- **Explore comparisons** holds breakdowns by count, intensity and load. **Trends** holds longer histories. Keep technical provenance in **Data sources**.
- **Training** and **The next morning** expand only for clipped prose. Filip rejected inline lists of supporting dates in these rows. The average HRV and HRV by load controls are separate.

## Evidence to preserve

A fictional example is “Of the five workouts that felt harder than expected, four still left you satisfied.” Both answers must come from the same sessions. Likewise, a claim that HRV rose while the athlete felt less rested requires the same date pairs. Separate totals cannot establish overlap.

Consult [matching](../adr/0005-personalized-morning-similarity.md), [observations](../adr/0009-report-observations.md) and [Daily startup](../adr/0011-daily-report.md) before changing selection or caching. Use the [decision index](../adr/README.md) for other features.

## Collaboration

Discuss trade-offs in Polish. Preserve the language of personal notes. Check only screenshots the owner identifies. Keep personal data out of examples. Use [saved fictional trials](../experiments/ai/openai-prompts.md) for writing work. Get [approval](../../AGENTS.md#always) before paid trials, including fictional ones. Personal uploads require the owner's consent.

After a milestone, replace stale items in [current-state.md](current-state.md). Keep the next step, unresolved choices and verification status there. Put reusable device checks in the [iPhone checklist](../product/iphone-checks.md).
