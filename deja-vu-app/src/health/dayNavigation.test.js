import { expect, test } from "bun:test";
import { dayAfterSwipe, isHorizontalSwipe } from "./dayNavigation";

test("swiping right goes back and left goes forward one date", () => {
  expect(dayAfterSwipe(6, 7, 90, 8, 0)).toBe(5);
  expect(dayAfterSwipe(2, 7, -180, 0, 0)).toBe(3);
  expect(dayAfterSwipe(4, 7, 25, 1, 0.6)).toBe(3);
});
test("clamp both edges without wrapping", () => {
  expect(dayAfterSwipe(0, 7, 75, 0, 0)).toBe(0);
  expect(dayAfterSwipe(6, 7, -75, 0, 0)).toBe(6);
});
test("ignore taps, vertical scrolls, diagonal movement and short drags", () => {
  expect(isHorizontalSwipe(6, 1)).toBe(false);
  expect(isHorizontalSwipe(30, 75)).toBe(false);
  expect(dayAfterSwipe(4, 7, -72, 65, -1)).toBe(4);
  expect(dayAfterSwipe(4, 7, 31, 2, 0.1)).toBe(4);
});
