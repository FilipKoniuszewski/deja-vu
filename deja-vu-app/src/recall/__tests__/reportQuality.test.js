import { expect, test } from "bun:test";
import { outcomes } from "../outcomes";
import { selectContext } from "../reportObservations";
import { recoveryQuality, workoutQuality } from "../reportQuality";

const date = (i) => +new Date(2026, 2, 28 + i);
const scores = { energy: 3, rested: 3, motivation: 3, soreness: 3 };
function sample(
  n,
  hearts,
  ratings = [],
  baselines = hearts,
  estimated = [],
  incomplete = false,
) {
  const matches = Array.from({ length: n }, (_, i) => ({
    date: date(i * 2),
    hrvBaseline: baselines.includes(i) ? 90 : null,
  }));
  const readings = [];
  const entries = new Map();
  const loads = new Map();
  matches.forEach(({ date: start }, i) => {
    loads.set(start, {
      name: "Typical load",
      estimated: estimated.includes(i),
    });
    for (const day of [start, date(i * 2 + 1)]) {
      if (hearts.includes(i))
        readings.push({ date: day, hrv: 90, resting: null });
      if (ratings.includes(i)) entries.set(day, scores);
    }
  });
  const report = outcomes(matches, readings, date(n * 2), 1);
  return recoveryQuality(
    selectContext(report, entries, undefined, loads),
    1,
    loads,
    incomplete,
  );
}

test("unchanged pairs qualify by coverage within the selected group", () => {
  const three = [0, 1, 2],
    four = [...three, 3];
  expect(sample(4, four).hrv.placement).toBe("headline");
  expect(sample(4, four).resting.placement).toBe("omit");
  expect(sample(2, [0, 1]).hrv.placement).toBe("details");
  expect(sample(3, three).hrv.reasons).toEqual(["atMinimum"]);
  expect(sample(8, four).hrv.placement).toBe("caveat");
  expect(sample(9, four).hrv.placement).toBe("details");
});

test("shared dates and prior averages each need their own coverage", () => {
  const q = sample(6, [0, 1, 2, 3, 4], [1, 2, 3, 4, 5], [0, 1, 2], [0]);
  expect(q.hrv.reasons).toContain("estimated");
  expect(q.baseline.total).toBe(3);
  for (const field of q.ratings) {
    expect(field.rating.total).toBe(5);
    expect(field.joint).toEqual({
      placement: "caveat",
      total: 4,
      possible: 6,
      reasons: ["partialCoverage"],
    });
    expect(field.jointBaseline).toMatchObject({
      placement: "details",
      total: 2,
      possible: 6,
    });
  }
  expect(sample(6, [0, 1, 2], [3, 4, 5]).ratings[0].joint.placement).toBe(
    "omit",
  );
});

test("incomplete check-in reads limit only claims involving ratings", () => {
  const all = [0, 1, 2, 3];
  const q = sample(4, all, all, all, [], true);
  expect(q.hrv.placement).toBe("headline");
  expect(q.ratings[0].rating.reasons).toEqual(["incompleteRead"]);
  expect(q.ratings[0].joint.placement).toBe("caveat");
});

test("session coverage and rated days are independent", () => {
  const group = {
    total: 4,
    ratedDays: 3,
    classifiedSessions: 4,
    ratedWithEstimatedIntensity: 0,
  };
  expect(workoutQuality(group).placement).toBe("headline");
  expect(workoutQuality({ ...group, ratedDays: 2 }).placement).toBe("caveat");
  expect(workoutQuality({ ...group, classifiedSessions: 9 }).placement).toBe(
    "details",
  );
  expect(
    workoutQuality({ ...group, ratedWithEstimatedIntensity: 1 }).reasons,
  ).toEqual(["estimated"]);
  expect(workoutQuality(null, true).placement).toBe("omit");
});
