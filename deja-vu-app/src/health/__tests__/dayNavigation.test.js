import { expect, test } from "bun:test";
import { pageAtOffset, visibleBottom } from "../dayNavigation";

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
