import { baselineContext, signedPercent } from "./baselineContext";

type LoadGroup = { pairs: Parameters<typeof baselineContext>[0] };

// Keep one unit across the list, even when only one date lacks a baseline.
export function loadPercentages(groups: readonly LoadGroup[]) {
  const values: string[] = [];
  for (const { pairs } of groups) {
    const average = baselineContext(pairs);
    if (!average || average.count !== pairs.length) return null;
    values.push(signedPercent(average.after));
  }
  return values;
}

const short = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function loadDate(date: number, year: number) {
  const d = new Date(date);
  const label = short.format(d).replace(",", "");
  return d.getFullYear() === year ? label : label + " " + d.getFullYear();
}

export function pairedChange(before: number, after: number) {
  const change = Number((after - before).toFixed(1));
  return (change > 0 ? "+" : change < 0 ? "−" : "") + Math.abs(change);
}
