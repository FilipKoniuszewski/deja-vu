import { expect, test } from "bun:test";
import { recoveryRows } from "../recoveryRows";

const three =
  "3 days later · Your HRV was higher 3 days after 4 of 6 matched single-workout mornings.";
const seven =
  "7 days later · Your HRV was lower 7 days after 3 of 5 matched single-workout mornings.";

test("saved reports share the group, keeping each period's direction and count", () => {
  expect(recoveryRows(three + "\n" + seven)).toEqual({
    group: "After similar mornings with one workout",
    rows: [
      {
        label: "3 days later",
        arrow: "↗",
        text: "HRV was higher in 4 of 6 cases.",
      },
      {
        label: "7 days later",
        arrow: "↘",
        text: "HRV was lower in 3 of 5 cases.",
      },
    ],
  });
});

test("different groups keep their own labels and next morning stays independent", () => {
  const next = "You felt more rested the next morning.";
  const result = recoveryRows(
    next +
      "\n" +
      three +
      "\n7 days later · Energy was lower on 2 of 4 multiple-workout days.",
  );
  expect(result.group).toBeUndefined();
  expect(result.rows[0].text).toBe(next);
  expect(result.rows[1].text).toContain("single-workout");
  expect(result.rows[2].text).toContain("multiple-workout");
});

test("never strip qualifications or contradict a time label", () => {
  expect(recoveryRows("Your HRV was unchanged.")).toBeUndefined();
  for (const line of [
    three.replace("3 days after", "7 days after"),
    seven.replace("mornings.", "mornings (estimated load)."),
  ]) {
    expect(recoveryRows(line).rows[0].text).toBe(line.split(" · ")[1]);
  }
});

test("short comparisons preserve the direction even when capitalized", () => {
  const result = recoveryRows(
    "3 days later · HRV was HIGHER on 4 of 6 matched days.\n7 days later · HRV was unchanged on 2 of 5 matched days.",
  );
  expect(result.group).toBe("After similar mornings");
  expect(result.rows.map((row) => row.arrow)).toEqual(["↗", "→"]);
});
