import { test, expect, mock } from "bun:test";
import { shiftDay } from "../../health/dayNavigation";
import { basis, pace, similarWeeks } from "../match";
import {
  longestRun,
  weekProfile,
  matchingWorkouts,
  weekChange,
} from "../readTraining";

const date = +new Date(2026, 2, 30);
function run(offset, changes = {}) {
  const start = shiftDay(date, offset) + 7 * 3600000;
  return {
    id: "r" + offset,
    start,
    end: start + 3600000,
    seconds: 3600,
    sport: 37,
    activity: "Running",
    cycling: false,
    meters: 12000,
    watts: null,
    averageHR: 150,
    ...changes,
  };
}
const ride = { sport: 13, activity: "Cycling", cycling: true, watts: 200 };
const signal = new AbortController().signal;
const index = (records) => ({
  records,
  power: mock(async () => null),
  averageHR: mock(async () => 121),
});
test("pace, sport and time filter before HR reads, even on a historical day", async () => {
  const past = index([
    run(-1),
    run(-2, { meters: 5000 }),
    run(-3, ride),
    run(-4, { seconds: 5000 }),
    run(-5, { meters: null }),
    run(-6, { id: "r0" }),
    run(-7, { end: date + 1 }),
    run(-366),
    run(0),
    run(1),
  ]);
  const result = await matchingWorkouts(run(0), [], past, signal);
  expect(result.map((w) => w.id)).toEqual(["r-1"]);
  expect(past.averageHR).toHaveBeenCalledTimes(1);
  expect(past.power).not.toHaveBeenCalled();
  expect(pace(run(0))).toBe(300);
  expect(pace(run(0, { activity: "Swimming", meters: 3000 }))).toBe(120);
  expect(basis(run(0, { meters: 0 }))).toBe("duration");
});
test("rides with power require comparable watts; missing HR preserves a match", async () => {
  const past = index([run(-1, ride), run(-2, ride), run(-3, ride)]);
  past.power = async (id) => ({ "r-1": 224, "r-2": 225 })[id] ?? null;
  past.averageHR = async () => null;
  const matches = await matchingWorkouts(run(0, ride), [], past, signal);
  expect(matches.map((w) => [w.id, w.watts, w.averageHR])).toEqual([
    ["r-1", 224, null],
  ]);
});
test("prefer the same session order and limit HR reads to six matches", async () => {
  const first = (i) =>
    run(i, { ...ride, id: "bike" + i, start: shiftDay(date, i) + 4 * 3600000 });
  const past = index([
    ...Array.from({ length: 10 }, (_, i) => run(-1 - i)),
    first(-10),
  ]);
  const rows = await matchingWorkouts(run(0), [first(0)], past, signal);
  expect(rows.map((w) => w.id)).toEqual([
    "r-10",
    "r-1",
    "r-2",
    "r-3",
    "r-4",
    "r-5",
  ]);
  expect(past.averageHR).toHaveBeenCalledTimes(6);
  await expect(
    matchingWorkouts(run(0), [], past, AbortSignal.abort()),
  ).rejects.toThrow();
});
const week = (i) => [run(i), run(i + 2, ride), run(i + 3)];
test("week windows use local weekdays across DST, count sessions separately and exclude the selected day", () => {
  const rows = [...week(-7), run(-7, { id: "second" }), ...week(-14), run(0)];
  const { current, matches } = similarWeeks(date, rows);
  expect(current.days.map((d) => new Date(d.date).getHours())).toEqual(
    Array(7).fill(0),
  );
  expect(current.start).toBe(+new Date(2026, 2, 23));
  expect([current.count, current.active]).toEqual([4, 3]);
  expect(matches.map((m) => m.week.start)).toEqual([shiftDay(date, -14)]);
});
test("reject unrelated sports, incomplete and oversized weeks; blank follow-up is unknown", () => {
  const other = week(-35).map((w) => ({ ...w, sport: 46 }));
  const long = week(-42).map((w) => ({ ...w, seconds: 4800 }));
  const crossing = week(-49);
  crossing[2].end = shiftDay(date, -42) + 1;
  const rows = [...week(-7), ...week(-21), ...other, ...long, ...crossing];
  const result = similarWeeks(date, rows);
  expect(result.matches).toHaveLength(1);
  expect(result.matches[0].after).toBeNull();
  expect(
    similarWeeks(date, [
      ...rows,
      ...long.map((w) => ({
        ...w,
        start: w.start + 28 * 86400000,
        end: w.end + 28 * 86400000,
      })),
    ]).matches[0].week.start,
  ).toBe(shiftDay(date, -21));
  expect(similarWeeks(date, [run(-1), ...week(-14)]).matches).toHaveLength(0);
});
test("compare like weekdays only, with independent coverage for energy and HRV", () => {
  const values = Array.from({ length: 14 }, (_, i) => ({
    hrv: i < 7 ? 50 : 60,
    energy: null,
  }));
  values[0].hrv = null;
  values[8].hrv = null;
  expect(weekChange(values, "hrv")).toEqual({ pairs: 5, delta: 10 });
  expect(weekChange(values, "energy")).toEqual({ pairs: 0, delta: null });
  expect(weekChange(values.slice(0, 11), "hrv")).toEqual({
    pairs: 2,
    delta: null,
  });
});

test("the last complete Mon–Sun week stays fixed until next Monday", () => {
  const rows = [...week(-14), ...week(-7), ...week(0)];
  for (let i = 0; i < 7; i++) {
    const { current, matches } = similarWeeks(shiftDay(date, i), rows);
    expect(current.start).toBe(shiftDay(date, -7));
    expect(current.count).toBe(3);
    expect(matches.map((m) => m.week.start)).toEqual([shiftDay(date, -14)]);
  }
  expect(similarWeeks(shiftDay(date, 7), rows).current.start).toBe(date);
});

test("keep only full weeks available throughout the selected week", () => {
  const rows = [...week(-7), ...week(-357), ...week(-364)];
  expect(similarWeeks(shiftDay(date, 1), rows).matches).toHaveLength(1);
  expect(similarWeeks(shiftDay(date, 6), rows).matches).toHaveLength(1);
});

test("count every qualifying week but show at most the five closest, with recent ties first", () => {
  for (const n of [0, 1, 4, 5, 6, 12, 50]) {
    const rows = Array.from({ length: n + 1 }, (_, i) =>
      week(-7 * (i + 1)),
    ).flat();
    const result = similarWeeks(date, rows.reverse());
    expect(result.total).toBe(n);
    expect(result.matches.map((m) => m.week.start)).toEqual(
      Array.from({ length: Math.min(n, 5) }, (_, i) =>
        shiftDay(date, -7 * (i + 2)),
      ),
    );
  }
});

test("a closer older week displaces a weaker one without changing the total or its follow-up", () => {
  const recent = week(-14).map((w) => ({ ...w, seconds: 3000 }));
  const rows = [
    ...week(-7),
    ...recent,
    ...[-21, -28, -35, -42, -49].flatMap(week),
  ];
  const result = similarWeeks(date, rows);
  expect(result.total).toBe(6);
  expect(result.matches[0].after.seconds).toBe(9000);
  expect(result.matches.at(-1).week.start).toBe(shiftDay(date, -49));
});

test("equal average watts support only an average comparison", async () => {
  const { heartText } = await import("../heartText");
  const mean = ([x, y]) => (x + y) / 2;
  const target = run(0, { ...ride, watts: mean([100, 300]) });
  const past = index([run(-1, ride)]);
  past.power = async () => mean([200, 200]);
  const matches = await matchingWorkouts(target, [], past, signal);
  expect(matches).toHaveLength(1);
  expect(heartText(target, matches, 1)).toEndWith("at similar average power.");
});

for (const [activity, key, a, b] of [
  ["Cycling", "indoor", true, false],
  ["Swimming", "swimLocation", 1, 2],
]) {
  test(
    activity +
      " excludes conflicting settings while retaining unknown settings",
    async () => {
      const past = index([
        run(-1, { activity, [key]: b }),
        run(-2, { activity }),
        run(-3, { activity, [key]: a }),
      ]);
      const rows = await matchingWorkouts(
        run(0, { activity, [key]: a }),
        [],
        past,
        signal,
      );
      expect(rows.map((w) => w.id).sort()).toEqual(["r-2", "r-3"]);
    },
  );
}

test("weekly zone shares weight observed time and keep sport totals separate", () => {
  const ride = { activity: "Cycling", points: 50, zones: [0, 0, 60000, 0, 0] };
  const swim = {
    activity: "Swimming",
    points: 20,
    zones: [0, 0, 0, 20000, 0],
    estimated: true,
  };
  expect(weekProfile([ride, ride, swim])).toBe(
    "Cycling 100 pts · Swimming 20 pts · Z4–5 · 14% of recorded HR time (estimated)",
  );
  expect(weekProfile([ride])).toBe("Z4–5 · 0% of recorded HR time");
  for (const zones of [null, [0, 0, 0, 0, 0], [1, 2], [-1, 0, 0, 0, 3]])
    expect(weekProfile([ride, { ...swim, zones }])).toBe("");
});
test("multiple workouts on a day do not extend a sequence across a gap", () => {
  const { current } = similarWeeks(
    date,
    [-7, -6, -6, -4, -3, -2].map((n) => run(n)),
  );
  expect(longestRun(current)).toBe(3);
});
test("daily resting HR coverage is independent from overnight HRV", () => {
  const days = Array.from({ length: 14 }, (_, i) => ({
    resting: i < 7 ? 55 : i < 10 ? 51 : null,
    hrv: null,
  }));
  expect(weekChange(days, "resting")).toEqual({ pairs: 3, delta: -4 });
  days[7].resting = null;
  expect(weekChange(days, "resting")).toEqual({ pairs: 2, delta: null });
});

test("a missing score preserves the measured zone subset without reporting a weekly total", async () => {
  const { weeklyLoadText } = await import("../readTraining");
  const row = { ...run(-1), points: 50, zones: [30000, 0, 0, 10000, 0] };
  const missing = { ...run(-2), points: null };
  expect(weeklyLoadText(date, [row, missing], 2)).toBe(
    "1 of 2 scored\nZ4–5 · 25% of recorded HR time",
  );
  expect(weeklyLoadText(date, [missing], 1)).toBe("0 of 1 scored");
  expect(weeklyLoadText(date, [row], 2)).toBeNull();
  expect(weeklyLoadText(date, [row], 1)).toBe(
    "50 pts\nZ4–5 · 25% of recorded HR time",
  );
});
