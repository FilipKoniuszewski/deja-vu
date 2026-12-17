import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { writeTrial } from "../../../scripts/reportTrial";
import { fictionalProfile } from "../../../scripts/fictionalProfiles";
import { reportContext } from "../reportContext";

const trial = readFileSync(
  new URL("../../../../doc/experiments/ai/report-writing.md", import.meta.url),
  "utf8",
);

// Check the actual saved copy. Numeric order follows the reviewed sentences.
function savedText(heading) {
  return trial
    .split("## " + heading + "\n")[1]
    .split("\n## ")[0]
    .replace(/^> ?/gm, "")
    .trim();
}
function draft(heading) {
  const text = savedText(heading);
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

for (const profile of ["new", "established"]) {
  test(
    "replay the " + profile + " contextual draft with a fictional writer",
    async () => {
      const heading = profile === "new" ? "New athlete" : "Established athlete";
      const saved = savedText(heading + " with context");
      const text = await writeTrial(
        profile,
        async ({ instructions, input }) => {
          const { context, sevenDayLoadVsPriorFourWeekAveragePercent: change } =
            JSON.parse(input);
          expect(instructions).toContain("only if a percentage is supplied");
          expect(input).not.toMatch(/localDates|fictional-session|note/);
          expect(context.reference.scoresOutOfFive).toMatchObject({
            energy: 2,
            motivation: 4,
          });
          const minutes = context.reference.sleepMinutes;
          expect(saved).toContain(
            Math.floor(minutes / 60) +
              " h " +
              String(minutes % 60).padStart(2, "0") +
              " min",
          );
          expect(context.nextMorning).toEqual(
            reportContext(fictionalProfile(profile)).context.nextMorning,
          );
          if (profile === "new") {
            expect(change).toBeUndefined();
            expect(saved).not.toMatch(/%|training load/);
          } else {
            expect(change).toBe(20);
            expect(saved).toContain(change + "% above");
          }
          return saved;
        },
      );
      const historical = text.slice(text.indexOf("**"));
      expect(
        historical
          .split("**The next morning**")
          .map((part) =>
            Array.from(part.matchAll(/\d+/g), (m) => Number(m[0])),
          ),
      ).toEqual(draft(heading));
    },
  );
}

test("the trial rejects empty and oversized writer responses", async () => {
  for (const answer of ["  ", "word ".repeat(86)]) {
    await expect(writeTrial("new", async () => answer)).rejects.toThrow(
      "1–85 words",
    );
  }
});
