import { beforeAll, describe, expect, mock, test } from "bun:test";

// react-native cannot load under Bun, so stand in for the one export motion
// uses and record the curves it asks for.
const curves = [];
mock.module("react-native", () => ({
  Easing: {
    bezier: (...points) => {
      curves.push(points);
      return (t) => t;
    },
  },
}));

let motion;
beforeAll(async () => {
  motion = await import("../motion");
});

describe("swapDirection", () => {
  const tabs = ["Daily", "Trends"];

  test("a later tab enters from the right and an earlier one from the left", () => {
    expect(motion.swapDirection(tabs, "Daily", "Trends")).toBe(1);
    expect(motion.swapDirection(tabs, "Trends", "Daily")).toBe(-1);
  });

  test("direction follows the order, not the distance, across skipped pages", () => {
    const pages = ["Week", "Daily", "Trends"];
    expect(motion.swapDirection(pages, "Week", "Trends")).toBe(1);
    expect(motion.swapDirection(pages, "Trends", "Week")).toBe(-1);
    expect(motion.swapDirection(pages, "Daily", "Week")).toBe(-1);
  });
});

describe("canStartBackSwipe", () => {
  test("only a gesture starting in the left edge can go back", () => {
    expect(motion.canStartBackSwipe(16, 50, 0)).toBe(true);
    expect(motion.canStartBackSwipe(17, 50, 0)).toBe(false);
  });

  test("the first move still counts when the responder resets dx on grant", () => {
    const start = 6;
    const grant = { moveX: 45, dx: 0, vx: 0.8 };
    expect(
      motion.dragGoesBack(motion.swipeDistance(start, grant), grant.vx, 393),
    ).toBe(true);
    expect(motion.swipeDistance(start, { moveX: 100, dx: 55 })).toBe(94);
  });

  test("leftward drags and slight movement at the edge do not take a tap", () => {
    expect(motion.canStartBackSwipe(0, -90, 0)).toBe(false);
    expect(motion.canStartBackSwipe(0, 8, 0)).toBe(false);
    expect(motion.canStartBackSwipe(0, 9, 0)).toBe(true);
  });

  test("vertical scrolling wins until the rightward drag exceeds 1.5 times the vertical movement", () => {
    for (const dy of [-20, 20]) {
      expect(motion.canStartBackSwipe(0, 10, dy)).toBe(false);
      expect(motion.canStartBackSwipe(0, 30, dy)).toBe(false);
      expect(motion.canStartBackSwipe(0, 31, dy)).toBe(true);
    }
  });
});

describe("dragProgress", () => {
  test("a pushed screen stays fully shown until the finger moves right", () => {
    expect(motion.dragProgress(0, 390)).toBe(1);
    expect(motion.dragProgress(-40, 390)).toBe(1);
  });

  test("progress falls linearly with the drag", () => {
    expect(motion.dragProgress(100, 400)).toBeCloseTo(0.75, 10);
    expect(motion.dragProgress(195, 390)).toBeCloseTo(0.5, 10);
  });

  test("a drag across or past the full width hides the screen", () => {
    expect(motion.dragProgress(390, 390)).toBe(0);
    expect(motion.dragProgress(520, 390)).toBe(0);
  });

  test("an unmeasured width keeps the screen shown instead of dividing by it", () => {
    expect(motion.dragProgress(120, 0)).toBe(1);
    expect(motion.dragProgress(120, -390)).toBe(1);
  });
});

describe("dragGoesBack", () => {
  test("a slow drag goes back only beyond 35% of the width", () => {
    expect(motion.dragGoesBack(140, 0, 400)).toBe(false);
    expect(motion.dragGoesBack(141, 0, 400)).toBe(true);
    expect(motion.dragGoesBack(136, 0.1, 390)).toBe(false);
    expect(motion.dragGoesBack(137, 0.1, 390)).toBe(true);
  });

  test("a short drag goes back when flicked right faster than 0.5", () => {
    expect(motion.dragGoesBack(12, 0.5, 390)).toBe(false);
    expect(motion.dragGoesBack(12, 0.51, 390)).toBe(true);
    expect(motion.dragGoesBack(12, 1.8, 390)).toBe(true);
  });

  test("a long drag that ends with a quick move left cancels", () => {
    expect(motion.dragGoesBack(300, -0.51, 390)).toBe(false);
    expect(motion.dragGoesBack(300, -0.5, 390)).toBe(true);
    expect(motion.dragGoesBack(300, -0.2, 390)).toBe(true);
  });

  test("a drag that ends at or left of the start never goes back", () => {
    expect(motion.dragGoesBack(0, 2, 390)).toBe(false);
    expect(motion.dragGoesBack(-200, 2, 390)).toBe(false);
  });
});

describe("pinnedOffset", () => {
  const settled = 132;

  test("a page scrolled past the settled header lands right below it", () => {
    expect(motion.pinnedOffset(860, settled)).toBe(settled);
    expect(motion.pinnedOffset(132.5, settled)).toBe(settled);
  });

  test("a page at or above the settled point keeps its offset", () => {
    expect(motion.pinnedOffset(settled, settled)).toBe(settled);
    expect(motion.pinnedOffset(48, settled)).toBe(48);
    expect(motion.pinnedOffset(0, settled)).toBe(0);
  });

  test("negative iOS overscroll is kept rather than clamped to the top", () => {
    expect(motion.pinnedOffset(-47, settled)).toBe(-47);
  });
});

test("enter and exit curves keep x control points within 0..1, as React Native requires", () => {
  expect(typeof motion.enterEasing).toBe("function");
  expect(typeof motion.exitEasing).toBe("function");
  expect(curves.length).toBeGreaterThan(0);
  for (const [x1, , x2] of curves) {
    for (const x of [x1, x2]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
    }
  }
});
