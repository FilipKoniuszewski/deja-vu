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

function hasPoints(
  w: LoadRecord,
  date: number,
): w is LoadRecord & { points: number } {
  return (
    w.end <= date &&
    w.points !== null &&
    Number.isFinite(w.points) &&
    w.points > 0
  );
}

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
      if (!hasPoints(workout, date)) continue;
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

// Keep the chart local to Daily. Recall still receives only the totals.
export function dailyLoad(
  date: number,
  records: (LoadRecord & { activity: string })[],
) {
  const load = loadBefore(date, records);
  const { points } = load.week;
  const score =
    points === null ? "—" : Math.round(points).toLocaleString("en-GB");
  const start = shiftDay(date, -7);
  const recent = records.filter((w) => w.start >= start && w.start < date);
  const chart = Array.from({ length: 7 }, (_, i) => {
    const day = shiftDay(start, i);
    const sessions = recent.filter((w) => shiftDay(w.start, 0) === day);
    const measured = sessions.flatMap((w) =>
      hasPoints(w, date) ? [{ activity: w.activity, points: w.points }] : [],
    );
    // null means no score for a recorded workout. [] means no workouts.
    return sessions.length && !measured.length ? null : measured;
  });
  return { load, chart, score };
}
export type DailyLoad = ReturnType<typeof dailyLoad>;
