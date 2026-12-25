import { expect, test } from "bun:test";
import { replay } from "../replay";
import { shiftDay } from "../../health/dayNavigation";
const end = +new Date(2026, 3, 12);
const day = (n) => shiftDay(end, -n);
const mornings = Array.from({ length: 130 }, (_, i) => ({
  date: day(i),
  hrv: 55,
  count: 4,
  minutes: 440,
  partial: false,
}));
const records = mornings.map(({ date }, i) => ({
  id: String(i),
  start: date + 3600000,
  end: date + 7200000,
  activity: "Running",
  sport: 37,
  meters: i < 51 ? 10000 : 8000,
  seconds: 3600,
}));
const index = { records, power: async () => null, averageHR: async () => null };
const signal = new AbortController().signal;
test("thirty prior local mornings across DST suppress recent comparisons and exclude today", async () => {
  const result = await replay(end, mornings, index, signal);
  expect(result.eligible).toBe(30);
  expect(result.matched).toBe(30);
  expect(result.measured).toBeGreaterThan(0);
  expect(result.repeats).toBeGreaterThan(0);
  expect(
    await replay(
      end,
      mornings.slice(1),
      { ...index, records: records.slice(1) },
      signal,
    ),
  ).toEqual(result);
});
test("no retrospective measurement reads from the reference day or unfinished sessions", async () => {
  const ids = [];
  const changed = records.map((w, i) =>
    i === 31 ? { ...w, end: day(1) + 1 } : { ...w, meters: 10000 },
  );
  await replay(
    end,
    mornings.filter((_, i) => i === 1 || i > 30),
    {
      ...index,
      records: changed,
      averageHR: async (id) => {
        ids.push(id);
        return 123;
      },
    },
    signal,
  );
  expect(ids.length).toBeGreaterThan(0);
  expect(ids).not.toContain("31");
  expect(ids).not.toContain("1");
  expect(ids).not.toContain("0");
});
test("sparse and cancelled checks never invent activity", async () => {
  const result = await replay(end, mornings.slice(0, 2), index, signal);
  expect(result).toMatchObject({ eligible: 1, matched: 0, observations: 0 });
  await expect(
    replay(end, mornings, index, AbortSignal.abort()),
  ).rejects.toThrow("Cancelled");
});

test("changing figures can repeat a topic without repeating the sentence", async () => {
  const varied = records.map((r, i) => ({ ...r, meters: 11000 - 40 * i }));
  const result = await replay(
    end,
    mornings,
    { ...index, records: varied },
    signal,
  );
  expect(result.recurring).toBeGreaterThan(0);
  expect(result.recurring).toBeLessThan(result.observations);
  expect(result.repeats).toBe(0);
});

test("HR alternatives improve coverage for an otherwise identical run comparison", async () => {
  const same = records.map((w) => ({ ...w, meters: 10000 }));
  const baseline = await replay(
    end,
    mornings,
    { ...index, records: same },
    signal,
  );
  const result = await replay(
    end,
    mornings,
    { ...index, records: same, averageHR: async () => 135 },
    signal,
  );
  expect(result.heartSpread).toBe(5);
  expect(result.observations).toBe(baseline.observations + 5);
  expect(result.measured).toBe(result.observations);
  expect(result.recurring).toBe(0);
});
