import { minimumPairedDays } from "./trainingSummary";
import type { Outcomes } from "./outcomes";

export function morningReport(
  nextDay: Outcomes,
  workouts: ReadonlyMap<number, readonly unknown[]> | null,
  includeNextDayHrv = true,
) {
  const { rows } = nextDay;
  if (!rows.length) return "";
  const sentences: string[] = [];
  if (workouts) {
    const counts = rows.map(({ date }) => workouts.get(date)?.length ?? 0);
    const days = counts.filter((n) => n > 0).length;
    const total = counts.reduce((sum, n) => sum + n, 0);
    const when =
      rows.length === 1 ? "that day" : `${days} of ${rows.length} matched days`;
    sentences.push(
      total
        ? `You logged ${total} workout${total === 1 ? "" : "s"} on ${when}.`
        : "No workouts were found for these dates.",
    );
  }

  if (includeNextDayHrv) {
    const text = nextMorningHrv(rows);
    if (text) sentences.push(text);
  }
  return sentences.join(" ");
}

export function nextMorningHrv(input: Outcomes["rows"]) {
  const rows = input.filter((row) => row.hrv);
  const count = rows.length;
  if (count < minimumPairedDays) return "";
  const higher = rows.filter((r) => r.hrv && r.hrv.change > 0).length;
  const lower = rows.filter((r) => r.hrv && r.hrv.change < 0).length;
  const same = count - higher - lower;
  const most = Math.max(higher, lower, same);
  if (most > count / 2) {
    const direction =
      higher === most ? "higher" : lower === most ? "lower" : "unchanged";
    return `Your HRV was ${direction} the next morning in ${most} of ${count} comparisons.`;
  } else {
    const frequency = (n: number) =>
      n === 1 ? "once" : n === 2 ? "twice" : n + " times";
    const parts = [
      higher && "higher " + frequency(higher),
      lower && "lower " + frequency(lower),
      same && "unchanged " + frequency(same),
    ].filter(Boolean);
    return (
      "Next-morning HRV was " +
      parts.slice(0, -1).join(", ") +
      " and " +
      parts.at(-1) +
      "."
    );
  }
}
