import { expect, test } from "bun:test";
import { classifyDailyLoads, dailyLoadSummary } from "../dailyLoad";
import { outcomes } from "../outcomes";
import { trainingHrvComparison } from "../trainingSummary";

const date = (i) => +new Date(2026, 3, 1 + i);
const session = (i, points, id = String(i)) => ({
  id,
  start: date(i) + 8 * 3600000,
  end: date(i) + 9 * 3600000,
  points,
});
const prior = (end, base) =>
  Array.from({ length: 12 }, (_, i) => session(end - 12 + i, base + 4 * i));
const classify = (points, history = prior(0, 100)) =>
  classifyDailyLoads([date(0)], [...history, session(0, points)]).get(date(0));

test("interpolated quartiles include ties in the typical band", () => {
  // 100,104,...144 gives Q1=111 and Q3=133.
  expect(classify(110.99).name).toBe("Low load");
  expect(classify(111).name).toBe("Typical load");
  expect(classify(133).name).toBe("Typical load");
  expect(classify(133.01).name).toBe("High load");
  expect(
    classify(
      100,
      prior(0, 100).map((s) => ({ ...s, points: 100 })),
    ).name,
  ).toBe("Typical load");
});

test("identical points can change bands as prior training changes", () => {
  const loads = classifyDailyLoads(
    [date(0), date(60)],
    [...prior(0, 100), session(0, 180), ...prior(60, 200), session(60, 180)],
  );
  expect(loads.get(date(0)).name).toBe("High load");
  expect(loads.get(date(60)).name).toBe("Low load");
});

test("42 local dates include the oldest day across DST and exclude later workouts", () => {
  const history = prior(0, 100).slice(1);
  expect(
    classify(120, [...history, session(-43, 110), session(1, 300)]).name,
  ).toBe("Insufficient history");
  expect(classify(120, [...history, session(-42, 110)]).name).toBe(
    "Typical load",
  );
  expect(
    classify(120, [...history, session(-42, 110), session(-42, null, "bad")])
      .name,
  ).toBe("Insufficient history");
});
test("sum distinct workouts once, preserve estimates and reject partial days", () => {
  const workout = session(0, 70, "swim");
  expect(classify(60, [...prior(0, 100), workout, workout]).name).toBe(
    "Typical load",
  );
  expect(
    classify(60, [...prior(0, 100), { ...workout, estimated: true }]).estimated,
  ).toBe(true);
  expect(
    classify(60, [...prior(0, 100), { ...workout, points: null }]).name,
  ).toBe("Incomplete");
  expect(
    classify(60, [...prior(0, 100), { ...workout, end: date(1) + 1 }]).name,
  ).toBe("Incomplete");
});
test("HRV pairs stay separate from day counts, estimates and exclusions", () => {
  const dates = [0, 1, 2, 3, 4, 5, 6].map(date);
  const history = dates.map((date, i) => ({
    date,
    hrv: 100 + i,
    resting: null,
  }));
  const loads = classifyDailyLoads(dates, [
    ...prior(0, 100),
    session(0, 80),
    session(1, 80),
    session(2, 80),
    session(6, null),
  ]);
  const at = (h) =>
    dailyLoadSummary(outcomes(history, history, date(7), h), loads);
  expect(at(1).incomplete).toBe(1);
  expect(at(1).groups.map((g) => [g.name, g.days, g.paired])).toEqual([
    ["No workouts found", 3, 3],
    ["Low load", 3, 3],
  ]);
  expect(trainingHrvComparison(at(1).groups, 1).bars).toHaveLength(2);
  expect(at(3).groups[0].paired).toBe(1);
  expect(trainingHrvComparison(at(3).groups, 3).text).toContain(
    "3 days with low load",
  );
  expect(trainingHrvComparison(at(7).groups, 7)).toBeNull();
});
test("prior week context counts distinct scored sessions before the matched date, never a partial total", () => {
  const history = prior(0, 100);
  const same = session(-1, 15, "second");
  const classify = (more) =>
    classifyDailyLoads(
      [date(0)],
      [...history, same, same, session(0, 300), session(1, 900), ...more],
    ).get(date(0));
  expect(classify([]).previousWeek).toBe(
    history.slice(-7).reduce((s, w) => s + w.points, 15),
  );
  expect(
    classify([session(-2, null, "unscored")]).previousWeek,
  ).toBeUndefined();
});
