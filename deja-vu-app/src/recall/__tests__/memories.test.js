import { expect, test } from "bun:test";
import { memories } from "../memories";
import { outcomes } from "../outcomes";
import { readReportMornings } from "../recovery";
import { localDay } from "../../checkin/morning";

const date = (i) => +new Date(2026, 2, 28 + i);
const morning = { energy: 3, motivation: 3, soreness: 2, rested: 4 };
function input(n) {
  const matches = Array.from({ length: n }, (_, i) => ({
    date: date(i),
    score: 95 - i,
    hrv: 60,
    minutes: 400,
  }));
  const nextDay = outcomes(matches, matches, date(n), 1);
  return {
    matches,
    nextDay,
    sessions: [],
    scores: new Map(),
    notes: new Map(),
  };
}
function ride(i, id = String(i)) {
  return {
    id,
    start: date(i) + 60000,
    end: date(i) + 3600000,
    activity: "Cycling",
    rating: { difficulty: "As expected", satisfaction: "Satisfied" },
  };
}
test("a single personal entry qualifies without a follow-up, physiology alone does not", () => {
  const data = input(1);
  expect(memories(data)).toEqual([]);
  data.scores.set(date(0), morning);
  data.scores.set(date(1), morning);
  expect(memories(data)[0]).toMatchObject({ morning, hrv: null, energy: null });
});
test("prefer documentation and diversify equal coverage without reordering matches", () => {
  const data = input(9);
  const order = data.matches.slice();
  data.sessions = data.matches.map((_, i) => ride(i));
  data.sessions[5].activity = "Swimming";
  data.sessions[6].note = "Dobre nogi!";
  data.scores.set(date(6), morning);
  expect(memories(data).map((x) => x.match.date)).toEqual(
    [6, 5, 0, 1, 2].map(date),
  );
  expect(data.matches).toEqual(order);
});
test("keep the exact session note and count each UUID once across the spring clock change", () => {
  const data = input(4);
  const first = ride(1);
  const second = {
    ...ride(1, "two"),
    start: date(2) - 60000,
    end: date(2),
    note: "Łatwiej niż myślałem.",
  };
  data.sessions = [first, first, second, ride(2)];
  data.scores.set(date(1), morning);
  data.scores.set(date(2), { ...morning, energy: 5 });
  const card = memories(data)[0];
  expect(card.workouts).toEqual([first, second]);
  expect(card.featured).toBe(second);
  expect(card.energy).toBe(2);
  expect(card.hrv).toBe(0);
});
test("never substitute a longer horizon or promote an extreme outcome", () => {
  const data = input(5);
  data.sessions = [ride(0), ride(1)];
  data.nextDay.rows[1].hrv.change = 90;
  expect(memories(data)[0].match.date).toBe(date(0));
  data.nextDay = outcomes(data.matches, data.matches, date(5), 3);
  expect(memories(data)[0].hrv).toBeNull();
});
test("only matched mornings keep original notes, including yesterday and excluding late edits", async () => {
  const data = input(5);
  const keys = new Map(
    data.matches.map(({ date }, i) => [
      localDay(new Date(date)),
      {
        status: "saved",
        scores: morning,
        note: "Poranek " + i,
        recordedAt: new Date(date + 3600000).toISOString(),
        updatedAt: new Date(date + (i === 2 ? 14 : 2) * 3600000).toISOString(),
      },
    ]),
  );
  const result = await readReportMornings(
    [0, 2, 4].map((i) => data.matches[i]),
    date(5),
    new AbortController().signal,
    async (key) => keys.get(key),
  );
  expect([...result.notes]).toEqual([
    [date(0), "Poranek 0"],
    [date(4), "Poranek 4"],
  ]);
  expect(result.scores.get(date(1))).toEqual(morning);
});
