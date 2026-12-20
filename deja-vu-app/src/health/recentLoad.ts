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

type DisplayRecord = LoadRecord & {
  activity: string;
  issue?: import("./workouts").MissingIntensity;
};

// Keep presentation data local to Daily. Recall still receives only the totals.
export function dailyLoad(date: number, records: DisplayRecord[]) {
  const load = loadBefore(date, records);
  const { week } = load;
  const start = shiftDay(date, -7);
  const recent = records.filter((w) => w.start >= start && w.start < date);
  const chart = week.complete
    ? Array.from({ length: 7 }, (_, i) => {
        const day = shiftDay(start, i);
        return recent.flatMap((w) =>
          shiftDay(w.start, 0) === day && w.points !== null
            ? [{ activity: w.activity, points: w.points }]
            : [],
        );
      })
    : null;

  function note() {
    if (!week.sessions) return "No workouts";
    if (week.complete) return week.estimated ? "Estimated" : null;
    if (week.measured)
      return `${week.measured} of ${week.sessions} workouts${week.estimated ? " · Estimated" : ""}`;
    const zones = recent.filter((w) => w.issue === "zones");
    if (zones.length) {
      const sports = new Set(zones.map((w) => w.activity));
      return sports.size === 1
        ? "Set " + zones[0].activity.toLowerCase() + " zones"
        : "Set HR zones";
    }
    const issues = new Set(recent.map((w) => w.issue));
    if (issues.has("settings")) return "Can’t read zones";
    if (issues.has("heartRead")) return "Can’t read HR";
    if (issues.has("coverage") || issues.has("intervals"))
      return "Limited HR data";
    if (issues.has("noHR")) return "No HR data";
    return "Unavailable";
  }
  return { load, chart, note: note() };
}
export type DailyLoad = ReturnType<typeof dailyLoad>;
