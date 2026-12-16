import { shiftDay } from "./dayNavigation";
import { changePercent } from "./baseline";

export type LoadRecord = {
  seconds?: number;
  mean?: number;
  estimated?: boolean;
  start: number;
  end: number;
  points: number | null;
};
export const lookback = 35;

export function loadBefore(date: number, records: LoadRecord[]) {
  function window(from: number, to: number) {
    const start = shiftDay(date, -from);
    const end = shiftDay(date, -to);
    let estimated = false;
    let total = 0,
      measured = 0,
      sessions = 0;
    for (const workout of records) {
      if (workout.start < start || workout.start >= end) continue;
      sessions++;
      if (
        workout.end > date ||
        workout.points === null ||
        !Number.isFinite(workout.points) ||
        workout.points <= 0
      )
        continue;
      measured++;
      if (workout.estimated) estimated = true;
      total += workout.points;
    }
    return {
      estimated,
      points: measured ? total : null,
      measured,
      sessions,
      complete: sessions > 0 && measured === sessions,
    };
  }
  const week = window(7, 0);
  // Four disjoint weeks before the recent week. Empty weeks cannot confirm rest.
  const prior = [7, 14, 21, 28].map((offset) => window(offset + 7, offset));
  const usual = prior.every((w) => w.complete)
    ? prior.reduce((sum, w) => sum + (w.points ?? 0), 0) / 4
    : null;
  return {
    threeDays: window(3, 0),
    week,
    fourWeeks: window(28, 0),
    usual,
    estimatedChange: week.estimated || prior.some((w) => w.estimated),
    change: week.complete ? changePercent(week.points, usual) : null,
  };
}

export type RecentLoad = ReturnType<typeof loadBefore>;
