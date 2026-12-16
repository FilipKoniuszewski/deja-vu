import { test, expect } from "bun:test";
import { eligibleMorning } from "../morning";

test("matching and recovery reject edits before recording, after the cutoff or on another date", () => {
  const at = (h) => new Date(2026, 9, 25, h);
  const eligible = (recordedAt, updatedAt, limit) =>
    eligibleMorning(
      {
        status: "saved",
        recordedAt: at(recordedAt).toISOString(),
        updatedAt: at(updatedAt).toISOString(),
      },
      +at(0),
      +at(limit),
    );
  expect(eligible(7, 8, 8)).toBe(true);
  expect(eligible(8, 7, 9)).toBe(false);
  expect(eligible(-1, 7, 9)).toBe(false);
  expect(eligible(7, 9, 8)).toBe(false);
  expect(eligible(7, 13, 16)).toBe(false);
});
