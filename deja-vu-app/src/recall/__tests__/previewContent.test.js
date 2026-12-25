import { expect, test } from "bun:test";
import { reportPreview, supportingDays } from "../previewContent";
import { reportObservations } from "../reportObservations";
import { outcomes } from "../outcomes";

const day = (i) => +new Date(2026, 2, 27 + i);
function preview(horizon, sessions, scores) {
  const history = Array.from({ length: 12 }, (_, i) => ({
    date: day(i),
    hrv: 50 - i,
    resting: i === 0 ? null : 50,
  }));
  const report = outcomes(history.slice(0, 4), history, day(12), horizon);
  return reportPreview(
    reportObservations({ report, sessions, scores }),
    horizon,
  );
}
test("a missing workout read keeps overall recovery and separate measurement counts", () => {
  expect(preview(3).recovery).toMatchObject({
    context: "Across similar mornings",
    metrics: [
      {
        text: "Across 4 comparisons, your HRV was 3 ms lower on average 3 days later.",
      },
      {
        text: "Across 3 comparisons, your resting heart rate was unchanged (0 bpm) on average 3 days later.",
      },
    ],
  });
});
test("no workout recorded is distinct from rest, with check-ins independent of HRV", () => {
  const scores = new Map([0, 1, 2, 3].map((i) => [day(i), { rested: 4 - i }]));
  const { recovery, training } = preview(1, [], scores);
  expect(training).toBeUndefined();
  expect(recovery).toMatchObject({
    context: "After days with no recorded workout",
    rested: {
      text: "You felt less rested the next morning in 3 of 3 comparisons.",
    },
  });
  expect(recovery.metrics[0].observation.total).toBe(4);
});
test("rated workouts stay separate from the recovery context across horizons", () => {
  const sessions = [0, 1, 2, 3].map((i) => ({
    id: String(i),
    start: day(i),
    end: day(i) + 60000,
    mean: 4,
    rating: { difficulty: "Harder than expected", satisfaction: "Neutral" },
  }));
  const result = preview(7, sessions);
  expect(result.training.text).toBe(
    "4 of the 4 rated workouts with a high average HR zone felt harder than expected.",
  );
  expect(result.training).toEqual(preview(1, sessions).training);
  expect(result.recovery.context).toBe("After one workout");
  expect(result.recovery.metrics[0].text).toContain("7 days later");
});
test("positive and rounded zero changes remain explicit, with no empty recovery section", () => {
  const history = [0, 1, 2, 3].map((i) => ({
    date: day(i),
    hrv: 50 + i,
    resting: null,
  }));
  const [metric] = reportObservations({
    report: outcomes(history.slice(0, 3), history, day(5), 1),
  });
  expect(
    reportPreview([{ ...metric, mean: 1.55 }], 1).recovery.metrics[0].text,
  ).toContain("1.6 ms higher");
  expect(
    reportPreview([{ ...metric, mean: -0.01 }], 1).recovery.metrics[0].text,
  ).toContain("unchanged (0 ms)");
  expect(reportPreview([], 1).recovery).toBeNull();
});

test("every observation opens just its own pairs across DST, including zero and positive changes", () => {
  const history = Array.from({ length: 5 }, (_, i) => ({
    date: day(i),
    hrv: i === 0 ? null : 50 + i,
    resting: i === 4 ? null : 54,
  }));
  const report = outcomes(history.slice(0, 4), history, day(5), 1);
  const scores = new Map(
    history.map(({ date }, i) => [date, { rested: 5 - i }]),
  );
  const input = { report, scores, sessions: [] };
  const [felt, hrv, resting] = reportObservations(input);
  // An open observation retains its original evidence after the inputs change.
  scores.clear();
  report.rows.length = 0;
  const days = supportingDays(hrv);
  expect(days.map((d) => d.date)).toEqual([day(1), day(2), day(3)]);
  expect(days[1]).toEqual({
    date: day(2),
    followUp: day(3),
    before: "52 ms",
    after: "53 ms",
    change: "+1 ms",
  });
  expect(supportingDays(resting).map((d) => d.date)).toEqual([
    day(0),
    day(1),
    day(2),
  ]);
  expect(supportingDays(resting)[0].change).toBe("0 bpm");
  expect(supportingDays(felt)[0]).toMatchObject({
    before: "5/5",
    after: "4/5",
    change: "-1",
  });
  expect(reportPreview([resting], 1).recovery.metrics[0].text).toContain(
    "the next day",
  );
});

test("training sources group multiple rated workouts per day and omit unrelated sessions", () => {
  const report = outcomes([{ date: day(0) }, { date: day(1) }], [], day(4), 1);
  const sessions = [0, 0, 1, 1, 2].map((d, i) => ({
    id: String(i),
    start: day(d),
    end: day(d) + 60000,
    mean: i === 3 ? 2 : 4,
    rating: { difficulty: "As expected", satisfaction: "Satisfied" },
  }));
  sessions.push(sessions[0]);
  const input = { report, sessions };
  const [training] = reportObservations(input);
  sessions[0].rating.satisfaction = "Disappointed";
  sessions.length = 0;
  expect(supportingDays(training)[0].workouts[0].rating.satisfaction).toBe(
    "Satisfied",
  );
  expect(
    supportingDays(training).map((d) => d.workouts.map((w) => w.id)),
  ).toEqual([["0", "1"], ["2"]]);
});
