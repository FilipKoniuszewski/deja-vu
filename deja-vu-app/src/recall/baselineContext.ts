import { minimumPairedDays } from "./trainingSummary";
import type { Outcomes } from "./outcomes";

type Relative = Outcomes["rows"][number]["relativeHrv"];

// Average individual deviations, not raw readings from different training periods.
export function baselineContext(rows: readonly { relativeHrv?: Relative }[]) {
  const values = rows.flatMap((row) =>
    row.relativeHrv ? [row.relativeHrv] : [],
  );
  if (values.length < minimumPairedDays) return null;
  const average = (key: "before" | "after") =>
    values.reduce((sum, row) => sum + row[key], 0) / values.length;
  return {
    count: values.length,
    before: average("before"),
    after: average("after"),
  };
}

export function signedPercent(value: number) {
  const rounded = Number(value.toFixed(1));
  return (rounded > 0 ? "+" : rounded < 0 ? "−" : "") + Math.abs(rounded) + "%";
}

export function baselineDetail(value: NonNullable<Relative>) {
  return (
    "Prior 28-day average " +
    Number(value.baseline.toFixed(1)) +
    " ms · " +
    signedPercent(value.before) +
    " → " +
    signedPercent(value.after)
  );
}
