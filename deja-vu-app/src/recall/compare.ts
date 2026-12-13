export const historyDays = 365;
export const hrvLimit = 5;
export const sleepLimit = 30;
export type Morning = {
  date: number;
  minutes: number | null;
  hrv: number | null;
  partial: boolean;
  count: number;
};
type Complete = Morning & { hrv: number; minutes: number };

function usable(day: Morning): day is Complete {
  return (
    !day.partial &&
    day.minutes !== null &&
    day.minutes > 0 &&
    day.hrv !== null &&
    day.hrv > 0 &&
    day.count > 0
  );
}

export function compareMornings(reference: Morning, history: Morning[]) {
  if (!usable(reference)) return null;
  const first = new Date(reference.date);
  first.setDate(first.getDate() - historyDays);
  const candidates = history
    .filter(usable)
    .filter((d) => d.date >= +first && d.date < reference.date);
  const matches = candidates
    .map((day) => {
      const hrvDelta = day.hrv - reference.hrv;
      const sleepDelta = day.minutes - reference.minutes;
      // Integer equivalent of the sum of absolute differences divided by their limits.
      const distance =
        Math.abs(hrvDelta) * sleepLimit + Math.abs(sleepDelta) * hrvLimit;
      return { ...day, hrvDelta, sleepDelta, distance };
    })
    .filter(
      (d) =>
        Math.abs(d.hrvDelta) <= hrvLimit &&
        Math.abs(d.sleepDelta) <= sleepLimit,
    )
    .sort((a, b) => a.distance - b.distance || b.date - a.date);
  return { matches, available: candidates.length };
}
