import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openStore } from "../store";
import { localDay, reportLimits, type Attempt } from "../limits";

const defaults = reportLimits({});
const usage = {
  inputTokens: 10,
  cachedTokens: 0,
  outputTokens: 1,
  costNanoUsd: 30,
  latencyMs: 15,
  model: "fixture",
  promptVersion: "C",
};
test("automatic and manual limits share a monthly budget across local midnight and DST", () => {
  let now = new Date(2026, 2, 29, 0, 15).getTime();
  const store = openStore(":memory:", () => now);
  const limits = { ...defaults, monthlyNanoUsd: 600 };
  const run = (mode: Attempt["mode"], id: string) =>
    store.reserve({ mode, id, day: localDay(new Date(now)) }, limits, 100);
  try {
    expect(defaults).toEqual({ automatic: 1, manual: 4, monthlyNanoUsd: 5e9 });
    const first = run("automatic", "a");
    if (typeof first === "string") throw Error(first);
    expect(run("manual", "a")).toBe("duplicate");
    now = new Date(2026, 2, 29, 23, 59).getTime();
    expect(run("automatic", "b")).toBe("daily");
    for (let i = 0; i < 4; i++) expect(run("manual", String(i))).toBeObject();
    expect(run("manual", "c")).toBe("daily");
    now += 60_000;
    expect(run("automatic", "d")).toBeObject();
    expect(run("manual", "e")).toBe("budget");
    expect(() =>
      store.settle(first.hash, { ...usage, cachedTokens: 20 }),
    ).toThrow();
    store.settle(first.hash, usage);
    expect(() => store.settle(first.hash, usage)).toThrow();
    expect(run("manual", "e")).toBe("budget");
    expect(
      store.reserve({ mode: "manual", id: "e", day: "2026-03-30" }, limits, 70),
    ).toBeObject();
    now = new Date(2026, 3, 1).getTime();
    expect(run("automatic", "f")).toBeObject();
  } finally {
    store.close();
  }
});

test("outstanding holds survive a restart and are swept after 90 days", () => {
  const dir = mkdtempSync(join(tmpdir(), "limits-"));
  const path = join(dir, "test.sqlite");
  let now = Date.now();
  const attempt = {
    mode: "manual" as const,
    id: "private-request-id",
    day: localDay(new Date(now)),
  };
  let store = openStore(path, () => now);
  try {
    const token = store.pair(store.issueCode())!;
    store.close();
    const legacy = new Database(path);
    legacy.exec(
      "DROP TABLE attempts; DROP TABLE findings; PRAGMA user_version=1",
    );
    legacy.close();
    store = openStore(path, () => now);
    expect(store.accepts(token)).toBe(true);
    expect(store.reserve(attempt, defaults, 100)).toBeObject();
    store.close();
    store = openStore(path, () => now);
    expect(store.reserve(attempt, defaults, 100)).toBe("duplicate");
    expect(readFileSync(path).includes(attempt.id)).toBe(false);
    now += 90 * 86400000;
    store.sweep();
    expect(store.reserve(attempt, defaults, 100)).toBe("date");
    expect(
      store.reserve(
        { ...attempt, day: localDay(new Date(now)) },
        defaults,
        100,
      ),
    ).toBeObject();
    expect(store.accepts(token)).toBe(true);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("invalid settings fail closed and zero disables spending", () => {
  expect(() => reportLimits({ REPORT_MONTHLY_USD: "NaN" })).toThrow();
  expect(() => reportLimits({ REPORT_DAILY_AUTO: "1.2" })).toThrow();
  expect(
    reportLimits({
      REPORT_MONTHLY_USD: "0.25",
      REPORT_DAILY_AUTO: "0",
      REPORT_DAILY_MANUAL: "2",
    }),
  ).toEqual({ monthlyNanoUsd: 250000000, automatic: 0, manual: 2 });
});

test("unlimited manual updates retain the automatic limit, deduplication and monthly budget", () => {
  const limits = reportLimits({
    REPORT_DAILY_MANUAL: "unlimited",
    REPORT_MONTHLY_USD: "0.0000007",
  });
  const store = openStore(":memory:");
  const day = localDay(new Date());
  const run = (id: string, mode: Attempt["mode"] = "manual") =>
    store.reserve({ mode, id, day }, limits, 100);
  try {
    expect(run("first", "automatic")).toBeObject();
    expect(run("second", "automatic")).toBe("daily");
    for (let i = 0; i < 6; i++) expect(run(String(i))).toBeObject();
    expect(run("5")).toBe("duplicate");
    expect(run("6")).toBe("budget");
  } finally {
    store.close();
  }
});

test("the test host can lift both daily quotas without lifting the monthly budget", () => {
  const limits = reportLimits({
    REPORT_DAILY_AUTO: "unlimited",
    REPORT_DAILY_MANUAL: "unlimited",
    REPORT_MONTHLY_USD: "0.0000003",
  });
  const now = Date.now();
  const day = localDay(new Date(now));
  const store = openStore(":memory:", () => now);
  try {
    const run = (id: string) =>
      store.reserve({ id, day, mode: "automatic" }, limits, 100);
    expect(defaults.automatic).toBe(1);
    expect(run("first")).toBeObject();
    expect(run("second")).toBeObject();
    expect(run("second")).toBe("duplicate");
    expect(run("third")).toBeObject();
    expect(run("fourth")).toBe("budget");
    expect(() => reportLimits({ REPORT_MONTHLY_USD: "unlimited" })).toThrow();
  } finally {
    store.close();
  }
});
