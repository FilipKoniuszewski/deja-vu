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

test("a slow reading cannot leak a late observation or block cancellation", async () => {
  const selected = mornings.filter((_, i) => i === 1 || i > 30);
  const slow = {
    ...index,
    records: records.map((r) => ({ ...r, meters: 10000 })),
    averageHR: () => new Promise(() => {}),
  };
  expect(await replay(end, selected, slow, signal, undefined, 5)).toMatchObject(
    {
      matched: 1,
      deadlines: 1,
      failures: 0,
      observations: 0,
    },
  );
  const controller = new AbortController();
  const running = replay(end, selected, slow, controller.signal);
  controller.abort();
  await expect(running).rejects.toThrow("Cancelled");
});

test("replay uses ratings saved before that morning only after pairing", async () => {
  const selected = mornings.filter((_, i) => i === 1 || i > 30);
  const equal = {
    ...index,
    records: records.map((r) => ({ ...r, meters: 10000 })),
  };
  const rating = async (id) => ({
    version: 2,
    status: "saved",
    recordedAt: new Date(records[id].end).toISOString(),
    updatedAt: new Date(records[id].end).toISOString(),
    difficulty: +id >= 31 ? "Harder than expected" : "As expected",
  });
  const result = await replay(end, selected, equal, signal, rating);
  expect(result.pairedRatings).toBe(1);
  expect(result.incompleteRatings).toBe(0);
  const unreadable = await replay(end, selected, equal, signal, async () => {
    throw Error("unavailable");
  });
  expect(unreadable.incompleteRatings).toBe(1);
  expect(unreadable.pairedRatings).toBe(0);
  const late = async (id) => ({
    ...(await rating(id)),
    updatedAt: new Date(end).toISOString(),
  });
  const edited = await replay(end, selected, equal, signal, late);
  expect(edited.pairedRatings).toBe(0);
  expect(edited.difficulty.sparse).toBe(1);
  expect(result.difficulty).toEqual({
    sparse: 0,
    tied: 0,
    conflict: 0,
    qualified: 1,
  });
  const tied = await replay(end, selected, equal, signal, async (id) => ({
    ...(await rating(id)),
    difficulty: "As expected",
  }));
  expect(tied.difficulty.tied).toBe(1);
  expect(tied.pairedRatings).toBe(0);

  // The ten rated pairs have lower HR after similar mornings. All twenty
  // pairs together have higher median HR, so the joint claim must be omitted.
  const heart = {
    ...equal,
    averageHR: async (id) => {
      if (+id < 31 || +id > 50) return 125;
      return +id > 40 ? 140 : 120;
    },
  };
  const subset = await replay(end, selected, heart, signal, async (id) =>
    +id > 40 && +id <= 50 ? null : rating(id),
  );
  expect(subset.difficulty.conflict).toBe(1);
  expect(subset.pairedRatings).toBe(0);
  const differentPace = {
    ...index,
    records: records.map((r, i) => ({
      ...r,
      meters: i >= 31 && i <= 50 ? 10000 : 8000,
    })),
  };
  const mismatch = await replay(end, selected, differentPace, signal, rating);
  expect(mismatch.difficulty).toEqual({
    sparse: 0,
    tied: 0,
    conflict: 0,
    qualified: 0,
  });
});
