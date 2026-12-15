import { expect, test } from "bun:test";
import { morningDate, morningDifferences } from "../morningDifferences";
import { compareMornings } from "../compare";

test("weekday uses the local date, including midnight", () => {
  expect(morningDate.format(new Date(2026, 11, 15))).toBe("Tue, 15 Dec 2026");
});
test("historical differences preserve zero and omit absent pairs", () => {
  const match = {
    hrvDelta: -22,
    sleepDelta: 78,
    sleepingDelta: 0,
    restingDelta: null,
    load: { days: 7, match: 342, reference: 355 },
  };
  expect(morningDifferences(match)).toEqual([
    { label: "HRV", value: "−22 ms" },
    { label: "Sleep", value: "+1 h 18 min" },
    { label: "Sleeping HR", value: "0 bpm" },
    { label: "7D training load", value: "−13 pts" },
  ]);
});
test("resting HR is the historical morning minus the selected morning", () => {
  const day = {
    date: +new Date(2026, 11, 15),
    minutes: 420,
    hrv: 90,
    count: 1,
    partial: false,
  };
  const past = { ...day, date: +new Date(2026, 11, 8) };
  const rates = new Map([
    [day.date, 48],
    [past.date, 51],
  ]);
  const { matches } = compareMornings(day, [past], { rates });
  expect(morningDifferences(matches[0])).toEqual([
    { label: "HRV", value: "0 ms" },
    { label: "Sleep", value: "0 min" },
    { label: "Resting HR", value: "+3 bpm" },
  ]);
});
