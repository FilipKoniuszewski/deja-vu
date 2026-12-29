// Independent fictional labels. Compare retrieval for one question about
// feelings. The full group is still appropriate for measurement statistics.
import { compareMornings } from "../src/recall/compare";
import { shiftDay } from "../src/health/dayNavigation";
import { heldOut, type MorningCase, type Reading } from "./heldOutMornings";
import type { Scores } from "../src/checkin/morning";

const date = (ago: number) => shiftDay(+new Date(2026, 9, 26), -ago);
function measure(
  { today, earlier, accept, conflict }: MorningCase,
  refined: boolean,
) {
  const scores = new Map<number, Scores>();
  function night({ ago, hrv, minutes, partial, ratings }: Reading) {
    if (ratings) {
      const [energy, rested, motivation, soreness] = ratings;
      scores.set(date(ago), { energy, rested, motivation, soreness });
    }
    return {
      date: date(ago),
      hrv,
      minutes,
      partial: !!partial,
      count: hrv ? 4 : 0,
    };
  }
  const reference = night(today);
  const history = earlier.map(night);
  // A controlled second pass supplies identical sleeping HR for every
  // complete night. This isolates what an extra shared feature can change.
  const sleepingRates = refined
    ? new Map([reference, ...history].map((n) => [n.date, 55]))
    : undefined;
  const result = compareMornings(reference, history, { scores, sleepingRates });
  const group = result?.matches.map((m) => m.date) ?? [];
  const close = result?.checkInDates ?? [];
  function evaluate(dates: number[]) {
    const position = dates.findIndex((d) => accept.some((a) => date(a) === d));
    return {
      eligible: Number(accept.length > 0),
      first: Number(position === 0),
      top5: Number(position >= 0 && position < 5),
      top20: Number(position >= 0 && position < 20),
      falseReturn: Number(!accept.length && dates.length > 0),
      conflicts: dates.filter((d) => conflict.some((a) => date(a) === d))
        .length,
      unknown: dates.filter((d) => !today.ratings || !scores.has(d)).length,
      outsideLabels: dates.filter((d) => !accept.some((a) => date(a) === d))
        .length,
    };
  }
  return {
    group: evaluate(group),
    withinGroup: evaluate(group.filter((d) => close.includes(d))),
    separate: evaluate(close.slice(0, 20)),
  };
}

for (const refined of [false, true]) {
  const rows = heldOut.map((item) => measure(item, refined));
  console.log(refined ? "With shared sleeping HR" : "Initial ranking");
  console.table(
    (["group", "withinGroup", "separate"] as const).map((method) => {
      const totals: Record<string, number> = {};
      for (const row of rows)
        for (const [name, n] of Object.entries(row[method]))
          totals[name] = (totals[name] ?? 0) + n;
      return { method, cases: rows.length, ...totals };
    }),
  );
}
