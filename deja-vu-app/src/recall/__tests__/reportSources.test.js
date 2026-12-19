import { expect, test } from "bun:test";
import { noteTrialContext } from "../../../scripts/reportNotes";
import { familiarDay, reportSections, reportText } from "../reportSections";
import { reportSources, readSources, sourceRows } from "../reportSources";
import { shiftDay } from "../../health/dayNavigation";
import { localDay } from "../../checkin/morning";

const reference = +new Date(2026, 3, 3);
const dates = new Map(
  Array.from({ length: 8 }, (_, i) => [
    "m" + (i + 1),
    shiftDay(reference, -2 - i),
  ]),
);
const facts = noteTrialContext("twoSessions", true);
const text = "Today.\n\nTraining\nRated rides.\n\nRecovery\nPaired readings.";

test("preserve the training denominator and each recovery population independently", () => {
  const links = reportSources(facts, dates, reference, text);
  const training = links.Training[0].days;
  expect(training.length).toBe(8);
  const rows = sourceRows(training);
  expect(rows.length).toBe(7);
  expect(rows[0].count).toBe(2);
  const group = (metric) =>
    links.Recovery.find((g) => g.metric === metric).days;
  expect(group("hrv")).toHaveLength(6);
  expect(group("rested")).toHaveLength(5);
  expect(group("joint")).toEqual(
    facts.nextMorning.ratings
      .find((a) => a.metric === "rested")
      .withHrv.sources.map((s) => localDay(new Date(dates.get(s)))),
  );
  expect(readSources(JSON.stringify(links), "2026-04-03")).toEqual(links);
  expect(JSON.stringify(links)).not.toMatch(
    /note|private|fictional|Cycling|Interwały/,
  );
  const one = reportSources(
    facts,
    dates,
    reference,
    "Today.\n\nTraining\nRated rides.",
  );
  expect(one.Recovery).toBeUndefined();
  expect(reportSources(facts, new Map(), reference, text)).toBeUndefined();
  expect(
    reportSources(facts, dates, reference, "Old.\n\nHistorical."),
  ).toBeUndefined();
});

test("calendar pairs use the next local midnight and never include the reference day", () => {
  const [fall, spring] = sourceRows(["2026-03-29", "2026-10-25"]);
  expect(localDay(new Date(spring.next))).toBe("2026-03-30");
  expect(localDay(new Date(fall.next))).toBe("2026-10-26");
  for (const row of [spring, fall])
    expect(new Date(row.next).getHours()).toBe(0);
  for (const day of ["2026-04-02", "2026-04-03", "2026-02-30", "invalid"])
    expect(
      readSources(
        JSON.stringify({ Recovery: [{ metric: "hrv", days: [day] }] }),
        "2026-04-03",
      ),
    ).toBeUndefined();
  expect(readSources("{", "2026-04-03")).toBeUndefined();
});

test("a dated memory opens the exact saved day, including outside the local matches", () => {
  const day = +new Date(2025, 2, 30);
  const map = new Map([...dates, ["memory", day]]);
  for (const source of ["memory", "m2"]) {
    const value = reportText(
      {
        id: "r",
        similarMornings: 8,
        context: ["Today."],
        training: [],
        recovery: [],
        familiar: ["An earlier day."],
        familiarSource: source,
      },
      "r",
      { ...facts, recalled: {}, localMemories: [{ source: "m2" }] },
      map,
      reference,
    );
    const { detail } = reportSections(value).sections[0];
    expect(familiarDay(detail)).toBe(map.get(source));
  }
  expect(familiarDay("Sun, 30 Mar 2025 · One experience")).toBe(day);
  expect(familiarDay("Mon, 30 Mar 2025 · One experience")).toBeUndefined();
  expect(familiarDay("Sun, 30 Mar 2025")).toBeUndefined();
  expect(familiarDay(undefined)).toBeUndefined();
});
