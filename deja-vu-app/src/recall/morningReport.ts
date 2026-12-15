import type { Outcomes } from "./outcomes";

export function morningReport(
  nextDay: Outcomes,
  workouts: ReadonlyMap<number, readonly string[]> | null,
) {
  const { rows, hrv } = nextDay;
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

  if (hrv.count < 3) {
    sentences.push("Too few paired readings to summarize next-day HRV.");
  } else {
    const higher = rows.filter((r) => r.hrv && r.hrv.change > 0).length;
    const lower = rows.filter((r) => r.hrv && r.hrv.change < 0).length;
    const same = hrv.count - higher - lower;
    const most = Math.max(higher, lower, same);
    if (most > hrv.count / 2) {
      const direction =
        higher === most ? "higher" : lower === most ? "lower" : "unchanged";
      sentences.push(
        `Your HRV was ${direction} the next morning in ${most} of ${hrv.count} comparisons.`,
      );
    } else {
      const frequency = (n: number) =>
        n === 1 ? "once" : n === 2 ? "twice" : n + " times";
      const parts = [
        higher && "higher " + frequency(higher),
        lower && "lower " + frequency(lower),
        same && "unchanged " + frequency(same),
      ].filter(Boolean);
      sentences.push(
        "Next-morning HRV was " +
          parts.slice(0, -1).join(", ") +
          " and " +
          parts.at(-1) +
          ".",
      );
    }
  }
  return sentences.join(" ");
}
