# First AI writing trial · v5.3

These two English drafts were written by the assistant in a development session using the fictional [v1 contexts](../adr/0014-report-context.md). This is a single editorial trial. There was no model call from the app. It does not measure reliability across repeated generations.

## New athlete

> **3 similar mornings**
>
> You logged a workout on each of those days. You rated just 1 of the 3, so it’s too early to say how they typically felt.
>
> **The next morning**
>
> Your HRV rose all 3 times. That’s a small sample, and only 1 comparison included check-ins on both days.

## Established athlete

> **8 similar mornings**
>
> You rated 7 of 8 hard workouts. Of the 5 that felt harder than expected, 4 still left you feeling satisfied.
>
> **The next morning**
>
> On 3 of the 6 mornings with both readings and check-ins, your HRV rose but you felt less rested than the day before.

## Writing brief for a repeat trial

Run `TZ=Europe/Warsaw bun scripts/report-examples.ts` in the app package. Give the writer one fictional JSON object at a time, without the drafts or review. Use the same brief for both.

> Write a short English morning report for an endurance athlete. Open with the number of similar mornings. What training was recorded, how did it feel, and what happened the following morning? Use everyday language and at most 65 words. Choose one useful observation per section. Follow the input limits. Give the relevant counts and make limited coverage clear. If ratings are sparse, explain what is missing without inferring an outcome. Use only explicit overlap counts to describe things happening together. Do not infer why mornings matched. Leave out unsupported sections, advice and technical metadata.

## Evidence review

| Observation | Evidence in the fictional context | Interpretation boundary |
| --- | --- | --- |
| New athlete’s workouts | 3 matches, 3 recorded sessions, group of 3 days with one workout each, 1 rated session | No general claim about difficulty or satisfaction |
| New athlete’s HRV | 3 increases in 3 pairs, minimum sample, 1 check-in pair | No claim about feeling better or being ready |
| Established athlete’s workouts | 7 ratings from 8 hard workouts, 5 harder than expected, 4 both harder and satisfying | The 4 come from the explicit overlap, even though total satisfaction also happens to be 4 |
| Established athlete’s next morning | 3 higher HRV and worse rested scores among 6 shared pairs | 7 HRV pairs and 5 shared pairs with prior averages answer different questions |

The first draft is useful mainly for setting expectations. The second captures two experiences a single average would hide. The wording separates workout feedback from the following morning. The context provides no link between a specific difficulty rating and a change in recovery.

For v5.4, keep the short answer visible and let each observation open its contributing group. The v1 tokens identify the whole comparison group. They cannot identify which three mornings had both changes. To highlight those three dates, resolve the specific joint cell from local evidence. Never take the first three tokens. Keep the existing local summary available when generated copy is unavailable.

The [regression checks](../../deja-vu-app/src/recall/__tests__/reportWriting.test.js) compare the drafts’ numbers with the regenerated examples. Meaning, tone and usefulness still need human review.
