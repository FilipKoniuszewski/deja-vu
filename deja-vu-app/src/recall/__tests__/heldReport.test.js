import { expect, test } from "bun:test";
import {
  announced,
  awaitingReport,
  heldView,
  holdAnswer,
  holdLook,
  shownView,
  showReportAction,
} from "../heldReport";

const key = { date: 1, access: "0:0", checkIn: 0 };
const edited = { ...key, checkIn: 1 };
const loading = { status: "loading" };
const report = { status: "ready", text: "Today.", versionId: "v1" };

test("a check-in starts the wait at once on the first report of the day", () => {
  let held = holdLook(undefined, key, loading);
  expect(heldView(held, key)).toEqual(loading);
  // Without a check-in the full check has nothing to write.
  held = holdAnswer(held, key, undefined);
  expect(heldView(held, key)).toBeUndefined();
  expect(heldView(held, edited)).toEqual(loading);
  held = holdLook(held, edited, loading);
  expect(heldView(held, edited)).toEqual(loading);
});

test("a visible report stays through edits, and through an update until it is replaced", () => {
  let held = holdAnswer(holdLook(undefined, key, loading), key, report);
  expect(heldView(held, edited)).toEqual(report);
  // A late local look cannot replace it.
  held = holdLook(held, edited, loading);
  expect(heldView(held, edited)).toEqual(report);
  expect(shownView(loading, heldView(held, edited))).toEqual({
    ...report,
    status: "loading",
  });
  const next = { ...report, text: "New.", versionId: "v2" };
  expect(shownView(next, heldView(held, edited))).toEqual(next);
});

test("a failed first report falls back to the local summary without waiting again", () => {
  const held = holdAnswer(holdLook(undefined, key, loading), key, {
    status: "rejected",
  });
  expect(heldView(held, key)).toBeUndefined();
  expect(heldView(held, edited)).toBeUndefined();
});

test("another day or changed access never reuses a view", () => {
  const held = holdAnswer(undefined, key, report);
  expect(heldView(held, { ...key, date: 2 })).toBeUndefined();
  expect(heldView(held, { ...key, date: null })).toBeUndefined();
  expect(heldView(held, { ...key, access: "1:0" })).toBeUndefined();
  expect(heldView(undefined, key)).toBeUndefined();
  expect(shownView(undefined, undefined)).toBeUndefined();
});

test("the wait shows only while a first report can be written, even after a long wait", () => {
  const found = { headline: "8 similar mornings" };
  const none = { headline: "No close matches among 12 earlier mornings." };
  expect(awaitingReport(loading, undefined, false)).toBe(true);
  expect(awaitingReport(loading, found, false)).toBe(true);
  expect(awaitingReport(loading, found, true)).toBe(false);
  expect(awaitingReport({ ...loading, slow: true }, found, false)).toBe(true);
  expect(awaitingReport({ ...report, ...loading }, found, false)).toBe(false);
  expect(awaitingReport(undefined, found, false)).toBe(false);
  // No close match means nothing is written, while a saved report stays.
  expect(awaitingReport(loading, none, false)).toBe(false);
  expect(announced(loading, none)).toBeUndefined();
  expect(announced(loading, found)).toEqual(loading);
  expect(announced(loading, undefined)).toEqual(loading);
  expect(announced(report, none)).toEqual(report);
});

test("Dev can request another report after an automatic limit or a ready report", () => {
  for (const status of ["limit", "ready"]) {
    expect(showReportAction(status, true)).toBe(true);
    expect(showReportAction(status, false)).toBe(false);
  }
  expect(showReportAction("changed", false)).toBe(true);
});
