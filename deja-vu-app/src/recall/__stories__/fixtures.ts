// Fictional data for report stories. It runs the app's own matching and
// report calculations so stories show real thresholds and wording.
import type { Scores } from "../../checkin/morning";
import { shiftDay } from "../../health/dayNavigation";
import type { Session } from "../../health/workouts";
import { loadBefore } from "../../health/recentLoad";
import { compareMornings } from "../compare";
import { hrvByLoad } from "../dailyReport";
import { outcomes, type Horizon } from "../outcomes";
import { reportObservations } from "../reportObservations";
import type { SessionOutcome } from "../trainingSummary";

export const reference = +new Date(2026, 5, 12);
const days = 90;

// A repeating pattern keeps the history varied but deterministic.
const mornings = Array.from({ length: days + 1 }, (_, i) => {
  const date = shiftDay(reference, i - days);
  return {
    date,
    hrv: 60 + ((i * 7) % 11) - 5,
    minutes: 420 + ((i * 13) % 61) - 30,
    partial: false,
    count: 3,
  };
});
const history = mornings.map(({ date, hrv, partial, count }, i) => ({
  date,
  hrv,
  partial,
  count,
  resting: 50 + ((i * 3) % 5),
}));

export const search = compareMornings(mornings.at(-1)!, mornings)!;
export const matches = search.matches;

const base: Scores = { energy: 3, motivation: 4, soreness: 2, rested: 3 };
export const scores = new Map<number, Scores>([[reference, base]]);
export const notes = new Map<number, string>();
export const sessions: SessionOutcome[] = [];
matches.forEach(({ date }, i) => {
  if (i < 9) {
    scores.set(date, base);
    scores.set(shiftDay(date, 1), {
      ...base,
      rested: [4, 4, 2, 4, 3, 4, 2, 3, 4][i],
      energy: i % 2 ? 4 : 3,
    });
  }
  const start = date + 10 * 3600000;
  sessions.push({
    id: "fictional-" + i,
    start,
    end: start + 75 * 60000,
    activity: i % 3 ? "Cycling" : "Running",
    points: 90 + i * 5,
    mean: 3.2,
    rating:
      i < 5
        ? {
            difficulty: i < 3 ? "Harder than expected" : "As expected",
            satisfaction: i === 1 ? "Neutral" : "Satisfied",
          }
        : null,
  });
});
notes.set(matches[0].date, "Legs felt heavy on the climbs, fine after.");

export const recentLoad = loadBefore(reference, sessions);

export function report(horizon: Horizon = 1) {
  return outcomes(matches, history, reference, horizon);
}

export function observations(horizon: Horizon = 1) {
  return reportObservations({ report: report(horizon), sessions, scores });
}

// Assign matched days to load groups. Days without workouts form their own group.
const loadNames = ["Low load", "Typical load", "High load"] as const;
export const loads = new Map(
  matches.map(({ date }, i) => [
    date,
    { name: loadNames[i % 3], estimated: i === 4 },
  ]),
);
export function loadGroups() {
  const summaries = new Map(
    matches.map(({ date }, i) => [
      date,
      i % 4 === 3
        ? []
        : [
            {
              id: "fictional-" + i,
              label: "Cycling",
              start: date,
              end: date + 3600000,
              activity: "Cycling",
            },
          ],
    ]),
  );
  return hrvByLoad(report(), summaries, loads) ?? [];
}

// Fictional workouts. Heart rate samples load only when the sheet opens.
export const workouts = [
  {
    id: "fictional-ride",
    sport: 13 as Session["sport"],
    averageHR: 142,
    maximumHR: 176,
    readHeartSeries: () => new Promise(() => {}),
    start: matches[0].date + 7 * 3600000,
    activity: "Cycling",
    source: "Fictional Watch",
    seconds: 5400,
    meters: 48200,
    cycling: true,
    watts: 196,
  },
  {
    id: "fictional-run",
    sport: 37 as Session["sport"],
    averageHR: null,
    maximumHR: null,
    readHeartSeries: () => new Promise(() => {}),
    start: matches[0].date + 18 * 3600000,
    activity: "Running",
    source: "Fictional Watch",
    seconds: 1800,
    meters: 5400,
    cycling: false,
    watts: null,
  },
] as Session[];
