import { shiftDay } from "../health/dayNavigation";
import type { Session } from "../health/workouts";

export type Workout = Pick<
  Session,
  | "indoor"
  | "swimLocation"
  | "id"
  | "sport"
  | "activity"
  | "start"
  | "seconds"
  | "meters"
  | "cycling"
>;
export type Measured = Workout & Pick<Session, "averageHR" | "watts">;
type PastWorkout = Workout & { end: number };
export type MatchedWorkout = PastWorkout & Measured;
export const historyDays = 365;
export const positive = (v: number | null): v is number =>
  v !== null && Number.isFinite(v) && v > 0;
const day = (t: number) => shiftDay(t, 0);
export const pace = (w: Workout) =>
  positive(w.meters) && positive(w.seconds)
    ? (w.seconds * (w.activity === "Swimming" ? 100 : 1000)) / w.meters
    : null;

export function basis(w: Measured) {
  if (w.cycling && positive(w.watts)) return "power";
  if (["Running", "Swimming", "Walking"].includes(w.activity) && pace(w))
    return "pace";
  return positive(w.meters) ? "distance" : "duration";
}

function workoutsByDay(rows: PastWorkout[], before = Infinity) {
  const byDay = new Map<number, PastWorkout[]>();
  for (const x of rows) {
    if (x.start >= before) continue;
    const date = day(x.start);
    const group = byDay.get(date) ?? [];
    group.push(x);
    byDay.set(date, group);
  }
  return byDay;
}

function preceding(w: Workout, workouts: Workout[]) {
  return workouts
    .filter((x) => x.start < w.start && day(x.start) === day(w.start))
    .sort((a, b) => b.start - a.start)[0]?.sport;
}

// Rank using only the effort itself and its place in the day. Average HR,
// check-ins and later mornings are deliberately absent from the score.
export function workoutCandidates(
  target: Measured,
  today: Workout[],
  past: PastWorkout[],
) {
  if (!positive(target.seconds)) return [];
  const cutoff = day(target.start);
  const from = shiftDay(cutoff, -historyDays);
  const method = basis(target);
  const reference =
    method === "pace"
      ? pace(target)
      : method === "distance"
        ? target.meters
        : null;
  const previous = preceding(target, today);
  const rows = past.filter(
    (x) =>
      x.start >= from && x.start < cutoff && x.end <= cutoff && x.end > x.start,
  );
  const byDay = workoutsByDay(rows);
  return rows.flatMap((x) => {
    if (x.sport !== target.sport || x.id === target.id || !positive(x.seconds))
      return [];
    if (target.indoor != null && x.indoor != null && target.indoor !== x.indoor)
      return [];
    if (
      target.activity === "Swimming" &&
      target.swimLocation &&
      x.swimLocation &&
      target.swimLocation !== x.swimLocation
    )
      return [];
    const duration = Math.abs(x.seconds - target.seconds) / target.seconds;
    if (duration > 0.2) return [];
    let difference = 0;
    if (positive(reference)) {
      const value = method === "pace" ? pace(x) : x.meters;
      if (!positive(value)) return [];
      difference = Math.abs(value - reference) / reference;
      if (difference > (method === "pace" ? 0.1 : 0.2)) return [];
    }
    const before = preceding(x, byDay.get(day(x.start))!);
    return [
      {
        workout: x,
        score: duration + difference + (before === previous ? 0 : 0.12),
      },
    ];
  });
}

export function rankWorkouts(
  target: Measured,
  candidates: ReturnType<typeof workoutCandidates>,
  power: Map<string, number | null>,
) {
  const targetWatts = basis(target) === "power" ? target.watts : null;
  return candidates
    .flatMap(({ workout, score }) => {
      if (positive(targetWatts)) {
        const watts = power.get(workout.id) ?? null;
        if (!positive(watts)) return [];
        const difference = Math.abs(watts - targetWatts) / targetWatts;
        if (difference > 0.12) return [];
        score += difference;
      }
      return [{ workout, score }];
    })
    .sort((a, b) => a.score - b.score || b.workout.start - a.workout.start)
    .slice(0, 6)
    .map((x) => x.workout);
}

type WeekDay = {
  date: number;
  sessions: PastWorkout[];
  seconds: number;
};
export type Week = {
  start: number;
  days: WeekDay[];
  seconds: number;
  count: number;
  active: number;
  sports: Map<number, number>;
  complete: boolean;
};

function makeWeek(start: number, days: WeekDay[]): Week {
  const sports = new Map<number, number>();
  let complete = true,
    count = 0,
    seconds = 0;
  const end = shiftDay(start, 7);
  for (const d of days) {
    for (const w of d.sessions) {
      count++;
      if (!positive(w.seconds) || !(w.end > w.start && w.end <= end)) {
        complete = false;
        continue;
      }
      sports.set(w.sport, (sports.get(w.sport) ?? 0) + w.seconds);
      seconds += w.seconds;
    }
  }
  return {
    start,
    days,
    seconds,
    count,
    sports,
    complete,
    active: days.filter((d) => d.sessions.length).length,
  };
}

function weekDistance(a: Week, b: Week) {
  if (
    !a.complete ||
    !b.complete ||
    a.active < 2 ||
    b.active < 2 ||
    Math.abs(a.active - b.active) > 2
  )
    return Infinity;
  const volume = Math.abs(a.seconds - b.seconds) / a.seconds;
  let overlap = 0;
  for (const [sport, seconds] of a.sports)
    overlap += Math.min(
      seconds / a.seconds,
      (b.sports.get(sport) ?? 0) / b.seconds,
    );
  if (volume > 0.25 || overlap < 0.7) return Infinity;
  const rhythm =
    a.days.reduce(
      (sum, d, i) =>
        sum + Math.abs(d.seconds / a.seconds - b.days[i].seconds / b.seconds),
      0,
    ) / 2;
  return volume + 1 - overlap + 0.25 * rhythm;
}

// Anchor every day on the previous complete Monday–Sunday week.
// Resolve what followed only after selection. Never treat a blank week as rest.
export function similarWeeks(date: number, past: PastWorkout[]) {
  const monday = shiftDay(date, -((new Date(date).getDay() + 6) % 7));
  // Keep the same complete set even on Sunday, six days into the index window.
  const weekCount = Math.floor((historyDays - 6) / 7);
  const byDay = workoutsByDay(past, monday);
  const weeks = Array.from({ length: weekCount }, (_, i) => {
    const start = shiftDay(monday, -7 * (i + 1));
    return makeWeek(
      start,
      Array.from({ length: 7 }, (_, j) => {
        const date = shiftDay(start, j);
        const sessions = byDay.get(date) ?? [];
        return {
          date,
          sessions,
          seconds: sessions.reduce(
            (sum, w) => sum + (positive(w.seconds) ? w.seconds : 0),
            0,
          ),
        };
      }),
    );
  });
  const current = weeks[0];
  const ranked = weeks
    .slice(1)
    .map((week, i) => ({ week, i, score: weekDistance(current, week) }))
    .filter((x) => Number.isFinite(x.score))
    .sort((a, b) => a.score - b.score || a.i - b.i);
  const matches = ranked.slice(0, 5).map(({ week, i }) => ({
    week,
    after: weeks[i].complete && weeks[i].count ? weeks[i] : null,
  }));
  return { current, total: ranked.length, matches };
}
export type Weeks = ReturnType<typeof similarWeeks>;
