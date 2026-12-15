import type { compareMornings } from "./compare";

export type Match = NonNullable<
  ReturnType<typeof compareMornings>
>["matches"][number];

export const morningDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function difference(value: number, unit: string) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const n = Math.abs(value);
  if (unit === "min" && n >= 60) {
    const rest = n % 60;
    return sign + Math.floor(n / 60) + " h" + (rest ? " " + rest + " min" : "");
  }
  return sign + n + " " + unit;
}

export function morningDifferences(
  match: Pick<
    Match,
    "hrvDelta" | "sleepingDelta" | "restingDelta" | "sleepDelta" | "load"
  >,
) {
  const rows = [
    { label: "HRV", value: difference(match.hrvDelta, "ms") },
    { label: "Sleep", value: difference(match.sleepDelta, "min") },
  ];
  if (match.sleepingDelta !== null)
    rows.push({
      label: "Sleeping HR",
      value: difference(match.sleepingDelta, "bpm"),
    });
  if (match.restingDelta !== null)
    rows.push({
      label: "Resting HR",
      value: difference(match.restingDelta, "bpm"),
    });
  if (match.load) {
    const { days, match: past, reference } = match.load;
    rows.push({
      label: days + "D training load",
      value: difference(Math.round(past) - Math.round(reference), "pts"),
    });
  }
  return rows;
}
