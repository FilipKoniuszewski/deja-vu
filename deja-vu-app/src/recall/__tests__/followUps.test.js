import { expect, test } from "bun:test";
import { followUps } from "../followUps";
import {
  readSources,
  reportSources,
  sourceRows,
  sourceLabel,
} from "../reportSources";
import { reportText } from "../reportSections";
import { shiftDay } from "../../health/dayNavigation";
import { localDay } from "../../checkin/morning";
import { noteTrialContext } from "../../../scripts/reportNotes";

function sample() {
  const start = +new Date(2026, 2, 27);
  const matches = [0, 10, 20, 30].map((i) => ({ date: shiftDay(start, i) }));
  const history = [];
  const entries = new Map();
  for (const match of matches) {
    for (const offset of [0, 3, 7]) {
      const date = shiftDay(match.date, offset);
      const time = new Date(new Date(date).setHours(8)).toISOString();
      entries.set(date, {
        status: "saved",
        scores: {
          energy: offset === 7 ? 4 : 2,
          rested: 3,
          motivation: 3,
          soreness: offset === 3 ? 1 : 3,
        },
        note: "Never send this",
        recordedAt: time,
        updatedAt: time,
      });
      history.push({
        date,
        hrv: offset === 3 ? 52 : offset === 7 ? 47 : 50,
        resting: null,
      });
    }
  }
  return { matches, history, entries, reference: shiftDay(start, 40) };
}
test("fixed dates across DST, separate coverage and no extra notes or dates in aggregates", () => {
  const { matches, history, reference, entries } = sample();
  const day = matches[0].date;
  const late = shiftDay(day, 3);
  entries.get(late).updatedAt = new Date(
    new Date(late).setHours(13),
  ).toISOString();
  history.find((h) => h.date === shiftDay(day, 7)).partial = true;
  const { summaries, sources } = followUps(
    matches,
    history,
    reference,
    entries,
  );
  const [three, seven] = summaries;
  const value = (f, m) => f.observations.find((o) => o.metric === m);
  expect(value(three, "hrv").higher).toBe(4);
  expect(value(three, "soreness").lower).toBe(3);
  expect(value(seven, "hrv").lower).toBe(3);
  expect(value(seven, "energy").higher).toBe(4);
  expect(JSON.stringify(summaries)).not.toMatch(
    /2026|Never send|note|source|scores/,
  );
  const facts = {
    ...noteTrialContext("twoSessions", true),
    followUps: summaries,
  };
  const reply = {
    id: "r",
    similarMornings: 8,
    context: ["You slept 6 h."],
    training: [],
    familiar: [],
    recovery: [],
    day3: ["Your HRV rose in 4 of 4 pairs."],
  };
  const text = reportText(reply, "r", facts, new Map(), reference);
  expect(text).toContain("Recovery\n3 days later · Your HRV rose");
  expect(
    reportText(
      reply,
      "r",
      { ...facts, followUps: [seven] },
      new Map(),
      reference,
    ),
  ).toBeUndefined();
  const index = reportSources(facts, new Map(), reference, text, sources);
  const saved = readSources(
    JSON.stringify(index),
    localDay(new Date(reference)),
  );
  expect(saved.Recovery.every((g) => g.horizon === 3)).toBe(true);
  const group = saved.Recovery.find((g) => g.metric === "hrv");
  expect(sourceLabel(group)).toContain("3 days later");
  const row = sourceRows(group.days, group.horizon).find((r) => r.date === day);
  expect(row.next).toBe(late);
});
test("no substitute dates, reference-day outcomes, or sub-threshold comparisons", () => {
  const { matches, history, entries } = sample();
  const reference = shiftDay(matches[3].date, 7);
  const missing = shiftDay(matches[0].date, 7);
  entries.delete(missing);
  history.find((h) => h.date === missing).date = shiftDay(missing, 1);
  const { summaries } = followUps(matches, history, reference, entries);
  expect(summaries.map((f) => f.horizon)).toEqual([3]);
  expect(
    followUps(matches.slice(0, 2), history, reference, entries).summaries,
  ).toEqual([]);
});
