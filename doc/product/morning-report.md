# Morning report on Daily

The athlete slept poorly after two sessions yesterday and has hard cycling intervals in mind. In a few seconds, the report should answer “Have I felt like this before? What did I do, and how did it go?”

Lead with a useful contrast from the athlete’s history. Mention today’s measurements only when they help explain the comparison. Keep the original observations within reach. Leave detailed comparisons and supporting dates in Explore.

## Fictional example of the intended experience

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

This illustrates the tone and hierarchy. The date, numbers and narrative are invented. Omit unsupported sections. Each observation needs its own denominator and supporting dates. A single dated example may help when there is too little evidence for a pattern. Identify it as one experience. Avoid repetitive filler and cherry-picking the largest change.

## Current evidence rules

- **Training** answers explicit questions about difficulty or satisfaction first. A specific personal comparison or sequence can take priority over a generic summary. Prefer fresh observations. Combine compatible measurements and ratings only if their separate samples and dates fit. If space runs out, compare distinct days against the smaller comparison group. Several ratings on one day still describe one day.
- **Workout comparisons** pair one session per date on each side before reading results. Match sport, recorded setting and duration within 10%. Require at least three measured pairs. Compare median workout HR only for at least three pairs within 5% on average watts or pace and a difference of at least 3 bpm. These editorial cutoffs differ from [browsing similar workouts](../guide.md#training-comparisons).
- **Recurring comparisons** use the saved sport and selected comparison from the prior five local days. A report without these codes has no known topic. Exact wording still helps suppress duplicates. If close median pace or power would repeat a recent comparison, the phone can describe paired HR differences once in that window. Require at least six pairs with both HR readings and output within 5%, covering at least half the measured pairs. Count differences of 3 bpm or more in either direction and smaller differences separately. Omit empty categories.
- **Intensity** describes a time-weighted average HR zone. Two rides averaging 200 W could have very different structures. Attribute intent to the athlete's own note. Never infer intervals, base training or completion of a plan from averages.
- **Recovery** keeps independent counts for each metric and horizon. With permission to share a note, the existing writer can indicate a request for HRV three or seven days after similar load. The phone accepts one supported horizon. Missing intent or insufficient pairs leave the original Recovery section in place for this question. For this comparison use disjoint seven-day windows within 10% of the current measured load and the exact third or seventh local day. Require three pairs covering at least half the eligible windows. Count recorded workouts during those follow-up windows separately. Avoid causal claims.
- **Something familiar** can use one relevant date. A local memory with one eligible rated session may include energy and feeling rested from the next eligible calendar morning strictly before the report date. Missing days stay missing. Feedback and subsequent ratings cannot break a tie between candidate memories.

### Paired evidence and personal comparisons

For equally close durations prefer a comparable preceding sport on the same day. Freeze pairs before reading average HR or ratings. Both [difficulty ratings](../adr/0013-workout-feedback.md#report-eligibility) must be saved at or after workout completion and last edited before the reference date. Compare “harder than expected” counts only when they differ and at least three pairs have both ratings. Each source group lists only the retained dates. Equal proportions can still answer a direct question.

- With a qualifying HR contrast, require ratings on at least half the HR pairs. The rated subset must preserve the direction and at least 3 bpm of difference.
- With fewer than three HR pairs or a smaller HR difference, require ratings on at least half of **all** pairs within 5% on average watts or pace. Omit HR from the observation.

After two consecutive recorded workout days, a local Recovery fallback can compare the next morning’s energy rating with the previous morning’s rating. It uses disjoint three-day windows and requires at least three comparisons in each group. A day without a recorded workout cannot confirm rest. This observation is descriptive and has no causal interpretation.

## What to check in a draft

- Would the athlete learn something beyond the measurements already visible on Daily?
- Do the counts distinguish days, sessions, rated workouts and paired mornings? Use [shared evidence](../adr/0009-report-observations.md) for claims about overlap.
- Can the athlete tell a single memory from a pattern? A recalled session needs its original record. A previous report cannot establish what happened.
- Does the report leave the training decision to the athlete?

The [current report](../adr/0020-structured-report-verification.md) starts with context and can include each supported section independently. A dated memory requires a verified local date lookup. Keep dates and workout identifiers on the phone. Follow the [release plan](../plan/roadmap.md#release-plan) for semantic recall.
