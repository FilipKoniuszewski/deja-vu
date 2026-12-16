import { expect, test } from "bun:test";
import {
  shiftDay,
  calendarDays,
  monthStart,
  pageAtOffset,
  visibleBottom,
  workoutIndicator,
} from "../dayNavigation";

test("the newest date is on the right and a right swipe moves back", () => {
  expect(pageAtOffset(6 * 315, 315, 7)).toBe(6);
  expect(pageAtOffset(5 * 315, 315, 7)).toBe(5);
});
test("round fractional page offsets to the nearest date", () => {
  expect(pageAtOffset(449, 300, 7)).toBe(1);
  expect(pageAtOffset(451, 300, 7)).toBe(2);
  expect(pageAtOffset(900.8, 300.25, 7)).toBe(3);
});
test("elastic bounce cannot select a date outside the week", () => {
  expect(pageAtOffset(-200, 300, 7)).toBe(0);
  expect(pageAtOffset(2050, 300, 7)).toBe(6);
  expect(pageAtOffset(100, 0, 7)).toBe(0);
});

test("switching tabs holds only the visible extent, including a negative iOS inset", () => {
  expect(visibleBottom(87.5, 844, 1430)).toBe(932);
  expect(visibleBottom(-47, 844, 1430)).toBe(797);
  expect(visibleBottom(720, 844, 1430)).toBe(1430);
});

test("week jumps preserve local midnight across both clock changes", () => {
  for (const month of [2, 9]) {
    const start = +new Date(2025, month, 24);
    const next = shiftDay(start, 7);
    expect(next).toBe(+new Date(2025, month, 31));
    expect(shiftDay(next, -7)).toBe(start);
  }
});
test("calendar includes leap day and starts each row on Monday", () => {
  const cells = calendarDays(+new Date(2024, 1, 15));
  expect(cells).toHaveLength(42);
  expect(cells[0]).toBe(+new Date(2024, 0, 29));
  expect(cells).toContain(+new Date(2024, 1, 29));
  expect(monthStart(cells[0], -1)).toBe(+new Date(2023, 11, 1));
});

test("workout dots cap at three while VoiceOver keeps the exact session count", () => {
  expect([0, 1, 2, 3, 4].map((n) => workoutIndicator(n).dots)).toEqual([
    0, 1, 2, 3, 3,
  ]);
  expect(workoutIndicator(1).label).toBe("1 recorded workout");
  expect(workoutIndicator(4).label).toBe("4 recorded workouts");
  expect(workoutIndicator(0).label).toBe("No recorded workouts");
  expect(workoutIndicator(undefined)).toEqual({
    dots: 0,
    label: "Workout data unavailable",
  });
});
