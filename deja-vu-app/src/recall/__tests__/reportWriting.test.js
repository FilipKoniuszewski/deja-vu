import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fictionalProfile } from "../../../scripts/fictionalProfiles";
import { reportContext } from "../reportContext";

const trial = readFileSync(
  new URL("../../../../doc/plan/report-writing.md", import.meta.url),
  "utf8",
);

// Check the actual saved copy. Numeric order follows the reviewed sentences.
function draft(heading) {
  const section = trial.split("## " + heading + "\n")[1].split("\n## ")[0];
  const text = section.replace(/^> ?/gm, "").trim();
  expect(text.split(/\s+/).length).toBeLessThanOrEqual(65);
  return text
    .split("**The next morning**")
    .map((part) =>
      Array.from(part.matchAll(/\d+/g), (match) => Number(match[0])),
    );
}

test("sparse copy distinguishes a recorded workout from a rating", () => {
  const { context: c } = reportContext(fictionalProfile("new"));
  const { hrv, group, inRangeDays } = c.nextMorning;
  expect(group).toBe("1 workout");
  expect(inRangeDays).toBe(c.similarMornings);
  expect(hrv.higher).toBe(hrv.coverage.total);
  expect(hrv.coverage.reasons).toContain("atMinimum");
  expect(draft("New athlete")).toEqual([
    [c.similarMornings, c.coverage.ratedSessions, c.recordedSessions],
    [hrv.higher, c.coverage.groupPairedCheckIns],
  ]);
});

test("established copy uses both explicit overlaps and the correct denominators", () => {
  const { context: c } = reportContext(fictionalProfile("established"));
  const t = c.training;
  const harder = t.difficulty["Harder than expected"];
  const { hrv, ratings } = c.nextMorning;
  const shared = ratings.find((r) => r.metric === "rested").withHrv;
  expect(t.intensity).toBe("Hard");
  expect(t.sources).not.toEqual(hrv.sources);
  expect(shared.sources).toHaveLength(shared.coverage.total);
  expect(draft("Established athlete")).toEqual([
    [
      c.similarMornings,
      t.coverage.total,
      t.coverage.possible,
      harder,
      t.harderAndSatisfied,
    ],
    [shared.byChange.higher.worse, shared.coverage.total],
  ]);
});
