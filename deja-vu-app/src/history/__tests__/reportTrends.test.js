import { expect, test } from "bun:test";
import { reportTrends, trendText } from "../reportTrends";
import { auditLines, readAudit } from "../reportAudit";
import { localComparison } from "../../recall/localComparison";

test("local deadlines stop the child, while an error is distinct from a timeout", async () => {
  const controller = new AbortController();
  let child;
  const result = await localComparison(
    controller.signal,
    (signal) => {
      child = signal;
      return new Promise(() => {});
    },
    5,
  );
  expect(child.aborted).toBe(true);
  expect(result.status).toBe("deadline");
  const failed = await localComparison(controller.signal, async () => {
    throw Error("not saved");
  });
  expect(failed).toEqual({ status: "failed" });
  expect(controller.signal.aborted).toBe(false);
});

test("source overlap and local outcomes each have their own denominator", () => {
  const row = (n, comparison, days) => ({
    day: "2026-04-" + n,
    id: String(n),
    text: "Today\n\nTraining\nRated rides.\n\nRecovery\nPaired readings.",
    sourceDays: JSON.stringify({
      Training: [{ metric: "training", days: ["2026-04-01"] }],
      Recovery: days && [{ metric: "hrv", days }],
      audit: {
        training: { reason: "verified", comparison },
        recovery: { reason: "verified" },
        familiar: { reason: "omitted" },
      },
    }),
  });
  const rows = [
    row(18, "deadline", ["2026-04-01", "2026-04-02"]),
    row(17, "completed", ["2026-04-01"]),
    row(16, "failed"),
    row(15, undefined),
    row(14, "unknown", ["2026-04-20"]),
  ];
  const stats = reportTrends(rows);
  expect(stats).toMatchObject({
    comparison: { completed: 1, deadline: 1, failed: 1 },
    bothSourced: 2,
    additionalDates: 1,
  });
  expect(trendText(stats)).toContain("1 of 3 tracked reports");
  expect(trendText(stats)).toContain("1 of 2 reports with dates");
  expect(auditLines(readAudit(rows[0].sourceDays)).at(-1)).toContain(
    "3 s limit",
  );
});

test("late synchronous work cannot beat the delayed deadline timer", async () => {
  const result = await localComparison(
    new AbortController().signal,
    async () => {
      const until = performance.now() + 8;
      while (performance.now() < until) {
        /* simulate a blocked event loop */
      }
      return "late";
    },
    2,
  );
  expect(result).toEqual({ status: "deadline" });
});

test("topic diversity counts selected comparisons by sport, independent of wording", () => {
  const row = (
    n,
    codes,
    metric = "training",
    text = "Today\n\nTraining\nRide.",
  ) => ({
    day: "2026-04-" + n,
    id: String(n),
    text,
    sourceDays: JSON.stringify({
      Training: [{ metric, days: ["2026-04-01"] }],
      audit: {
        training: {
          reason: "verified",
          checks: codes.map((code) => ({ code })),
        },
        recovery: { reason: "omitted" },
        familiar: { reason: "omitted" },
      },
    }),
  });
  const cycling = ["cycling", "measured"];
  const stats = reportTrends([
    row(19, cycling),
    row(18, cycling, "training", "Today\n\nTraining\nDifferent ride."),
    row(17, cycling, "ratedMatch"),
    row(16, ["running", "measured"]),
    row(15, ["cycling", "duration"]),
    row(14, ["running", "unknown"]),
    row(13, ["cycling", "spread"]),
    row(12, cycling, "training", "Today"),
  ]);
  expect(stats).toMatchObject({ withTopic: 5, distinctTopics: 4 });
  expect(trendText(stats)).toContain("4 topics across 5 reports");
});

test("the same multi-session memory on different dates is still a repeated section", () => {
  const row = (day, date) => ({
    id: day,
    day,
    text: `Today\n\nSomething familiar\n${date} · One experience\nYou logged cycling that day. You rated 2 cycling sessions (2 as expected).`,
    sourceDays: null,
  });
  const rows = [
    row("2026-04-18", "Thu, 2 Apr 2026"),
    row("2026-04-17", "Wed, 1 Apr 2026"),
  ];
  expect(reportTrends(rows)).toMatchObject({ memories: 2, repeats: 1 });
});
