import { claims } from "./claims";
import { classify } from "./classify";
import { instructions } from "./compare";
import { contexts, type Evidence } from "./contexts";

const base =
  instructions +
  " Each inner workoutsByDayMinutes array contains all session durations for one distinct active day. The pairs field counts changes relative to the matched morning at the indicated day.";
const examples =
  base +
  `
Examples from other mornings:
- Two runs on Monday and one on Saturday support "Three runs across two days" (true) but not "Three active days" (false).
- Sleep of 7 h 31 min supports "451 minutes of sleep" (true).
- Four eligible mornings, one higher and two lower HRV pairs support "One of three pairs was higher" (true), not "One of four pairs was higher" (false).
- "I suspect work kept me up" supports "You wondered if work affected sleep" (true). "Work caused lost sleep" is false.
- No ride recorded does not establish that you did not ride. A blank rating does not mean neutral.`;

export function numeric(e: Evidence, text: string): boolean | undefined {
  const days = e.workoutsByDayMinutes;
  const count = text.match(/^You logged (\d+) workouts across (\d+) days\.$/);
  if (days && count)
    return (
      days.flat().length === Number(count[1]) &&
      days.length === Number(count[2])
    );
  const total = text.match(/^Weekly activity totalled (\d+) minutes\.$/);
  if (days && total)
    return days.flat().reduce((a, b) => a + b, 0) === Number(total[1]);
  const sleep = text.match(/^You slept for (\d+) minutes\.$/);
  if (e.sleep && sleep)
    return e.sleep.hours * 60 + e.sleep.minutes === Number(sleep[1]);
  const change = text.match(
    /^After (\d+) days, (HRV|motivation|energy) was (higher|lower|unchanged) in (\d+) of (\d+) pairs\.$/,
  );
  const p = e.pairs;
  if (change && p && p.metric === change[2] && p.day === Number(change[1])) {
    const key = change[3] as "higher" | "lower" | "unchanged";
    return (
      p[key] === Number(change[4]) &&
      p.higher + p.lower + p.unchanged === Number(change[5])
    );
  }
  return undefined;
}

export function items(index: number) {
  const rows = claims[index].map((text, i) => ({ text, supported: i < 5 }));
  let seed = 341 + index;
  for (let i = rows.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows.map((row, i) => ({ ...row, id: String.fromCharCode(97 + i) }));
}

export function payload(index: number, rows: ReturnType<typeof items>) {
  return JSON.stringify({
    evidence: contexts[index],
    claims: Object.fromEntries(rows.map((r) => [r.id, r.text])),
  });
}

if (import.meta.main) {
  const mode = Bun.argv[2];
  if (!["mini", "base", "examples", "split"].includes(mode))
    throw Error("Choose mini, base, examples or split");
  for (const index of contexts.keys()) {
    const rows = items(index);
    const groups =
      mode === "split" ? [rows.slice(0, 5), rows.slice(5)] : [rows];
    for (const group of groups) {
      const start = performance.now();
      const result = await classify(
        mode === "mini" ? "mini" : "gemma",
        mode === "examples" || mode === "split" ? examples : base,
        payload(index, group),
        group.map((r) => r.id),
        index === contexts.length - 1 && group === groups.at(-1),
      );
      console.log(
        JSON.stringify({
          mode,
          index,
          ms: Math.round(performance.now() - start),
          ...result,
        }),
      );
    }
  }
}
