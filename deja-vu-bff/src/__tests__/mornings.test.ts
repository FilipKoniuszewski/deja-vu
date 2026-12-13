import { expect, test } from "bun:test";
import { compare, demo, type Morning } from "../mornings";

test("rest is excluded from training totals", () => {
  expect([demo.matches.length, demo.trained, demo.reached]).toEqual([5, 4, 3]);
  expect(demo.matches[0]?.date).toBe("2026-12-06");
});

test("include both boundaries and exclude current, future and distant days", () => {
  const day: Morning = {
    date: "2026-01-01",
    hrv: 50,
    sleep: 400,
    outcome: "rest",
  };
  const today = { date: "2026-01-02", hrv: 45, sleep: 370 };
  const result = compare(today, [
    day,
    { ...day, hrv: 51 },
    { ...day, sleep: 401 },
    { ...day, date: today.date },
    { ...day, date: "2026-01-03" },
  ]);
  expect(result.matches).toEqual([day]);
  expect(result.trained).toBe(0);
  expect(compare(today, []).matches).toEqual([]);
});
