import { expect, test } from "bun:test";
import { estimateIntensity } from "../intensity";

test("maps each single-zone workout to its own HR level", () => {
  ["Recovery", "Easy", "Moderate", "Hard", "Very hard"].forEach(
    (label, index) => {
      const totals = Array(5).fill(0);
      totals[index] = 60000;
      expect(estimateIntensity(totals, 60).label).toBe(label);
    },
  );
});

test("weights by time and retains hard intervals in a mostly easy session", () => {
  const result = estimateIntensity([0, 90000, 0, 6000, 4000], 100);
  expect(result).toMatchObject({ label: "Easy", highTime: 10000 });
  expect(result.mean).toBeCloseTo(2.24);
  expect(estimateIntensity([0, 50000, 50000, 0, 0], 100).label).toBe(
    "Moderate",
  );
});

test("requires 80 percent coverage and consistent workout duration", () => {
  expect(estimateIntensity([0, 80000, 0, 0, 0], 100).label).toBe("Easy");
  for (const ms of [0, 79999, 100501, NaN, -1])
    expect(estimateIntensity([0, ms, 0, 0, 0], 100)).toBeNull();
  expect(estimateIntensity([0, 80000, 0, 0, 0], 0)).toBeNull();
  expect(estimateIntensity([], 100)).toBeNull();
});

test("duration scales training load while steady Z2 intensity stays easy", () => {
  for (const minutes of [30, 180]) {
    const result = estimateIntensity(
      [0, minutes * 60000, 0, 0, 0],
      minutes * 60,
    );
    expect(result.label).toBe("Easy");
    expect(result.load.points).toBe(minutes * 2);
  }
});
test("load counts fractional covered minutes in each zone without filling gaps", () => {
  const result = estimateIntensity([30000, 60000, 15000, 7500, 7500], 150);
  expect(result.load.byZone).toEqual([0.5, 2, 0.75, 0.5, 0.625]);
  expect(result.load.points).toBe(4.375);
});
