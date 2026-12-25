import { inComparisonGroup } from "../checkin/experience";
import { localDay } from "../checkin/morning";
import { baselineBefore, baselineDays } from "../health/baseline";
import { shiftDay } from "../health/dayNavigation";
import {
  loadBefore,
  type LoadRecord,
  type RecentLoad,
} from "../health/recentLoad";
import { historyDays, type Morning } from "./compare";
import type { SourceGroup } from "./reportSources";
import { minimumPairedDays, minimumRatedSessions } from "./trainingSummary";
import { concerns, type Search, type Year } from "./yearHistory";

export type Observation = { body: string; sources: SourceGroup[] };
const calendar = (dates: number[]) =>
  dates.map((date) => localDay(new Date(date))).sort();
const valid = (day?: Morning) =>
  day &&
  day.count > 0 &&
  !day.partial &&
  day.hrv != null &&
  Number.isFinite(day.hrv) &&
  day.hrv > 0
    ? day.hrv
    : null;

// Use the 28 calendar slots before each reading, never the current day's baseline for past days.
function above(day: Morning, byDate: Map<number, Morning>) {
  const value = valid(day);
  if (!value) return false;
  const prior = Array.from({ length: baselineDays }, (_, i) => ({
    hrv: valid(byDate.get(shiftDay(day.date, i - baselineDays))),
    partial: false,
    resting: null,
  }));
  const mean = baselineBefore(prior, prior.length).hrv;
  return mean !== null && value * 100 >= mean * 110;
}

export function personalPattern(
  day: Morning,
  history: Morning[],
  year: Year,
  hint: Search,
): Observation | undefined {
  const metric = hint.metric;
  if (hint.question !== "experience") return;
  const byDate = new Map(history.map((d) => [d.date, d]));
  if (metric && above(day, byDate)) {
    const sessions = year.rated.filter((w) => {
      const morning = byDate.get(w.date);
      return (
        morning &&
        inComparisonGroup(w.scores, metric) &&
        above(morning, byDate) &&
        hint.sport === w.activity
      );
    });
    const days = new Set(sessions.map((s) => s.date));
    if (
      sessions.length >= minimumRatedSessions &&
      days.size >= minimumPairedDays
    ) {
      const satisfied = sessions.filter(
        (w) => w.rating.satisfaction === "Satisfied",
      ).length;
      return {
        body:
          "Today’s HRV is at least 10% above your preceding 28-day average, and you reported " +
          concerns[metric] +
          ". On " +
          days.size +
          " earlier mornings with both features, you were satisfied with " +
          satisfied +
          " of " +
          sessions.length +
          " rated " +
          hint.sport.toLowerCase() +
          " sessions.",
        sources: [
          { metric: "contrast", days: calendar(sessions.map((w) => w.date)) },
        ],
      };
    }
  }
  if (!year.previousConfirmed) return;
  const recent = year.afterSport.filter(
    (m) => m.date >= shiftDay(day.date, -42),
  );
  for (const label of ["shoulders", "knees", "legs"]) {
    const mentions = recent.filter((m) => m.shared.includes(label));
    const noted = recent.filter((m) => m.noted);
    if (mentions.length >= minimumPairedDays)
      return {
        body:
          "Over the previous 6 weeks, " +
          mentions.length +
          " of " +
          noted.length +
          " morning notes after " +
          hint.previous.toLowerCase() +
          " mentioned " +
          label +
          ".",
        sources: [
          { metric: "following", days: calendar(noted.map((m) => m.date)) },
        ],
      };
  }
  if (!metric) return;
  const occurrences = recent.filter((m) => inComparisonGroup(m.scores, metric));
  if (occurrences.length < minimumPairedDays) return;
  return {
    body:
      "In the previous 6 weeks, you reported " +
      concerns[metric] +
      " on " +
      occurrences.length +
      " of " +
      recent.length +
      " logged mornings following " +
      hint.previous.toLowerCase() +
      ".",
    sources: [
      { metric: "following", days: calendar(recent.map((m) => m.date)) },
    ],
  };
}

// Aligned weekdays keep the seven-day exposure windows disjoint. Only inspect
// outcomes after choosing all windows by recorded load and completeness.
export function loadResponse(
  date: number,
  week: RecentLoad["week"] | null,
  history: Morning[],
  records?: LoadRecord[],
  horizon: 3 | 7 = 3,
): Observation | undefined {
  if (
    !week?.complete ||
    week.estimated ||
    !week.points ||
    week.points <= 0 ||
    !records?.length
  )
    return;
  const target = week.points;
  const windows: number[] = [];
  for (let i = 7; i <= historyDays - 7; i += 7) {
    const start = shiftDay(date, -i);
    if (shiftDay(start, horizon) >= date) continue;
    const prior = loadBefore(start, records).week;
    if (
      prior.complete &&
      !prior.estimated &&
      prior.points &&
      Math.abs(prior.points - target) <= target * 0.1
    )
      windows.push(start);
  }
  const byDate = new Map(history.map((d) => [d.date, d]));
  const pairs = windows.flatMap((date) => {
    const a = valid(byDate.get(date)),
      b = valid(byDate.get(shiftDay(date, horizon)));
    return a && b ? [{ date, higher: b > a }] : [];
  });
  if (pairs.length < minimumPairedDays || pairs.length * 2 < windows.length)
    return;
  // Count starts only within the paired follow-up windows. Their contents
  // never qualify a week or change the denominator.
  const between = pairs.reduce((sum, p) => {
    const end = shiftDay(p.date, horizon);
    return (
      sum +
      records.filter(
        (w) =>
          w.start >= p.date &&
          w.start < end &&
          w.end > w.start &&
          w.end <= date,
      ).length
    );
  }, 0);
  return {
    body:
      "After " +
      windows.length +
      " earlier weeks within 10% of your latest 7-day training load, HRV was higher on " +
      pairs.filter((p) => p.higher).length +
      " of " +
      pairs.length +
      " paired readings compared with the morning after each week." +
      (between
        ? " Across those follow-up windows you logged " +
          between +
          (between === 1 ? " workout." : " workouts.")
        : ""),
    sources: [
      { metric: "load", horizon, days: calendar(pairs.map((p) => p.date)) },
    ],
  };
}
