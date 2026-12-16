import { expect, test } from "bun:test";
import { loadDate, loadPercentages, pairedChange } from "../loadDisplay";

test("load rows retain weekdays and qualify dates outside the current local year", () => {
  expect(loadDate(+new Date(2026, 0, 1), 2026)).toBe("Thu 1 Jan");
  expect(loadDate(+new Date(2025, 11, 31), 2026)).toBe("Wed 31 Dec 2025");
});
test("HRV change is next morning minus matched morning with an explicit zero", () => {
  expect(pairedChange(130, 100)).toBe("−30");
  expect(pairedChange(100, 115)).toBe("+15");
  expect(pairedChange(123, 123)).toBe("0");
  expect(pairedChange(121.62, 121.6)).toBe("0");
  expect(pairedChange(98.4, 100.8)).toBe("+2.4");
});

function group(...values) {
  return {
    pairs: values.map((after) => ({
      relativeHrv: after == null ? null : { baseline: 100, before: 30, after },
    })),
  };
}

test("all load groups show mean next-morning deviations with signs and explicit zero", () => {
  expect(
    loadPercentages([group(4, 6, 9), group(-2, 0, 2), group(-3, -6, -6)]),
  ).toEqual(["+6.3%", "0%", "−5%"]);
});

test("one missing baseline keeps every group in ms even with three usable pairs left", () => {
  expect(loadPercentages([group(4, 6, 9), group(1, 2, null, 3)])).toBeNull();
});
