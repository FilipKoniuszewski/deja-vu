export const baselineDays = 28;
const minimum = 14;

type Measurements = {
  hrv: number | null;
  resting: number | null;
  minutes?: number | null;
  partial: boolean;
};

// Inputs have one slot per local calendar day, oldest first, including missing days.
export function baselineBefore(days: readonly Measurements[], index: number) {
  const prior = days.slice(Math.max(0, index - baselineDays), index);
  function average(metric: "minutes" | "hrv" | "resting") {
    const values = prior.flatMap((day) => {
      const value = day[metric];
      return value != null &&
        value > 0 &&
        Number.isFinite(value) &&
        !(metric === "hrv" && day.partial)
        ? [value]
        : [];
    });
    return values.length >= minimum
      ? values.reduce((a, b) => a + b, 0) / values.length
      : null;
  }
  return {
    minutes: average("minutes"),
    hrv: average("hrv"),
    resting: average("resting"),
  };
}

export function changePercent(value: number | null, mean: number | null) {
  if (value === null || mean === null || mean <= 0) return null;
  return Math.round((100 * (value - mean)) / mean);
}
