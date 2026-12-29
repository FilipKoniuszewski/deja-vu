import { baselineBefore, baselineDays } from "../health/baseline";
import { shiftDay } from "../health/dayNavigation";
import { loadBefore, type LoadRecord } from "../health/recentLoad";
import { fields, type Scores } from "../checkin/morning";
import { similarCheckIn } from "../checkin/experience";

export const historyDays = 365;
const minimumScore = 75;
const maxMatches = 20;
export type Morning = {
  date: number;
  minutes: number | null;
  hrv: number | null;
  partial: boolean;
  count: number;
  sleeping?: number | null;
  sleepingCount?: number;
};
type Complete = Morning & { hrv: number; minutes: number };
type Context = {
  sleepingRates?: Map<number, number>;
  rates?: Map<number, number | null>;
  scores?: Map<number, Scores>;
  records?: LoadRecord[];
};
export function usableMorning(day: Morning): day is Complete {
  return (
    !day.partial &&
    day.minutes !== null &&
    Number.isFinite(day.minutes) &&
    day.minutes > 0 &&
    day.hrv !== null &&
    Number.isFinite(day.hrv) &&
    day.hrv > 0 &&
    day.count > 0
  );
}

type Feature = number | null;
function deviation(value: Feature, mean: Feature) {
  return value === null || !mean ? null : 100 * (value / mean - 1);
}

function profiles(reference: Morning, history: Morning[], context: Context) {
  const first = shiftDay(reference.date, -historyDays);
  const byDate = new Map(history.map((d) => [d.date, d]));
  byDate.set(reference.date, reference);
  // Keep missing calendar slots so sparse records cannot expand a lookback.
  const days = Array.from(
    { length: historyDays + baselineDays + 1 },
    (_, i) => {
      const date = shiftDay(first, i - baselineDays);
      const day = byDate.get(date);
      return {
        date,
        hrv: day?.count ? day.hrv : null,
        partial: day?.partial ?? false,
        minutes: day?.partial ? null : (day?.minutes ?? null),
        resting: context.rates?.get(date) ?? null,
      };
    },
  );
  const records = context.records ?? [];
  function profile(day: Complete, i: number) {
    const baseline = baselineBefore(days, i);
    const previous = days.slice(i - 3, i);
    const trend = previous.every((d) => d.hrv && !d.partial)
      ? deviation(day.hrv, previous.reduce((s, d) => s + (d.hrv ?? 0), 0) / 3)
      : null;
    const nights = days.slice(i - 2, i + 1);
    const debt =
      baseline.minutes && nights.every((d) => d.minutes)
        ? Math.max(
            0,
            3 * baseline.minutes -
              nights.reduce((s, d) => s + (d.minutes ?? 0), 0),
          )
        : null;
    const { threeDays, week, change, estimatedChange } = loadBefore(
      day.date,
      records,
    );
    const yesterday = records.filter(
      (r) => r.start >= days[i - 1].date && r.start < day.date,
    );
    const complete =
      yesterday.length &&
      yesterday.every(
        (r) => r.end <= day.date && r.points !== null && r.seconds,
      );
    const minutes = complete
      ? yesterday.reduce((s, r) => s + (r.seconds ?? 0), 0) / 60
      : null;
    const intensity =
      minutes && yesterday.every((r) => r.mean != null)
        ? yesterday.reduce((s, r) => s + (r.mean ?? 0) * (r.seconds ?? 0), 0) /
          (minutes * 60)
        : null;
    return {
      day,
      sleeping: context.sleepingRates?.get(day.date) ?? null,
      hrvBaseline: baseline.hrv,
      hrv: deviation(day.hrv, baseline.hrv),
      morningRate: days[i].resting,
      resting: deviation(days[i].resting, baseline.resting),
      trend,
      sleep: deviation(day.minutes, baseline.minutes),
      debt,
      shortEstimated: threeDays.estimated,
      weekEstimated: week.estimated,
      estimatedChange,
      intensityEstimated: yesterday.some((r) => r.estimated),
      short: threeDays.complete ? threeDays.points : null,
      week: week.complete ? week.points : null,
      change,
      sessions: week.sessions || null,
      minutes,
      intensity,
      scores: context.scores?.get(day.date),
    };
  }
  return days.flatMap(({ date }, i) => {
    const day = byDate.get(date);
    return i >= baselineDays && day && usableMorning(day)
      ? [profile(day, i)]
      : [];
  });
}

type Profile = ReturnType<typeof profiles>[number];
type Term = [Feature, Feature, number, number?];
function score(a: Profile, b: Profile) {
  let sharedTerms = 0;
  function similarity(terms: Term[]) {
    let sum = 0,
      weight = 0;
    for (const [a, b, scale, w = 1] of terms) {
      if (a === null || b === null) continue;
      sharedTerms++;
      sum += w / (1 + ((a - b) / scale) ** 2);
      weight += w;
    }
    return weight ? sum / weight : null;
  }

  const personalized = a.hrv !== null && b.hrv !== null;
  const physiology = similarity([
    personalized ? [a.hrv, b.hrv, 15, 3] : [a.day.hrv, b.day.hrv, 8, 3],
    [a.resting, b.resting, 10],
    [a.sleeping, b.sleeping, 5],
    [a.trend, b.trend, 20],
  ])!;
  const sleep = similarity([
    [a.day.minutes, b.day.minutes, 60, 2],
    [a.sleep, b.sleep, 15, 2],
    [a.debt, b.debt, 90],
  ])!;
  // Session count alone cannot establish comparable workload.
  const load =
    a.week !== null && b.week !== null
      ? { days: 7, reference: a.week, match: b.week }
      : a.short !== null && b.short !== null
        ? { days: 3, reference: a.short, match: b.short }
        : null;
  // Discount only HR-derived terms affected on either side, once per pair.
  const trainingTerms: [Feature, Feature, number, number, boolean][] = [
    [a.short, b.short, 250, 2, a.shortEstimated || b.shortEstimated],
    [a.week, b.week, 500, 2, a.weekEstimated || b.weekEstimated],
    [a.change, b.change, 50, 1, a.estimatedChange || b.estimatedChange],
    [a.minutes, b.minutes, 60, 1, false],
    [
      a.intensity,
      b.intensity,
      1,
      1,
      a.intensityEstimated || b.intensityEstimated,
    ],
    [a.sessions, b.sessions, 4, 1, false],
  ];
  const supported: Term[] = trainingTerms.map(
    ([left, right, scale, weight, estimated]) => [
      left,
      right,
      scale,
      estimated ? weight * 0.5 : weight,
    ],
  );
  const training = load ? similarity(supported) : null;
  // Retain only the share of the 25 points supported by paired features.
  const totalWeight = trainingTerms.reduce(
    (sum, [, , , weight = 1]) => sum + weight,
    0,
  );
  const trainingWeight =
    training === null
      ? 0
      : (25 *
          supported.reduce(
            (sum, [left, right, , weight = 1]) =>
              sum + (left !== null && right !== null ? weight : 0),
            0,
          )) /
        totalWeight;
  const x = a.scores,
    y = b.scores;
  const checkIn =
    x && y ? similarity(fields.map(([key]) => [x[key], y[key], 2])) : null;
  const weights = 55 + trainingWeight + (checkIn === null ? 0 : 20);
  const value =
    (100 *
      (35 * physiology +
        20 * sleep +
        trainingWeight * (training ?? 0) +
        20 * (checkIn ?? 0))) /
    weights;
  return {
    similarity: value,
    sharedTerms,
    weights,
    personalized,
    parts: { physiology, sleep, training, checkIn },
    restingDelta:
      a.morningRate !== null && b.morningRate !== null
        ? b.morningRate - a.morningRate
        : null,
    sleepingDelta:
      a.sleeping !== null && b.sleeping !== null
        ? b.sleeping - a.sleeping
        : null,
    hrvChange: b.hrv,
    trainingWeight,
    load,
  };
}

export function compareMornings(
  reference: Morning,
  history: Morning[],
  context: Context = {},
) {
  if (!usableMorning(reference)) return null;
  const candidates = profiles(reference, history, context);
  const target = candidates.pop();
  if (!target || target.day.date !== reference.date) return null;
  // Self-comparison gives the maximum context supported by this reference.
  const possibleWeight = score(target, target).weights;
  const ranked = candidates
    .map((candidate) => {
      const day = candidate.day;
      const { similarity, weights, ...parts } = score(target, candidate);
      const coverage = weights / possibleWeight;
      // Only discount the margin above the cutoff. Eligibility stays unchanged.
      const adjusted =
        similarity >= minimumScore
          ? minimumScore + (similarity - minimumScore) * coverage
          : similarity;
      return {
        ...day,
        hrvBaseline: candidate.hrvBaseline,
        hrvDelta: day.hrv - reference.hrv,
        sleepDelta: day.minutes - reference.minutes,
        ...parts,
        score: adjusted,
      };
    })
    .filter((m) => m.score >= minimumScore)
    .sort(
      (a, b) =>
        b.score - a.score || b.sharedTerms - a.sharedTerms || b.date - a.date,
    );
  // Freeze the check-in shortlist before truncating the group. A supported
  // example can fall outside the 20 without changing any group statistic.
  const today = target.scores;
  const checkInDates = today
    ? ranked
        .filter(({ date }) => similarCheckIn(today, context.scores?.get(date)))
        .map(({ date }) => date)
    : undefined;
  const matches = ranked
    .slice(0, maxMatches)
    .map(({ sharedTerms, ...match }) => match);
  return {
    matches,
    available: candidates.length,
    referenceChange: target.hrv,
    ...(checkInDates && { checkInDates }),
  };
}
