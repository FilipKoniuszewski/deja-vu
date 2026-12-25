import { test, expect } from "bun:test";
import { auditReport, auditLines, readAudit } from "../reportAudit";

test("the history distinguishes a rejected link from a locally sourced alternative without saving arbitrary text", () => {
  const trace = {
    training: "verified",
    recovery: "verified",
    familiar: "rejected",
    familiarIssue: "connection",
  };
  const original = "Today\n\nTraining\nRated rides.";
  const final =
    original +
    "\n\nSomething familiar\nMon, 5 January 2026 · One experience\nLocal evidence.";
  const audit = auditReport({ trace }, {}, original, final);
  const saved = readAudit(JSON.stringify({ audit }));
  expect(auditLines(saved)[2]).toContain("No specific connection");
  expect(auditLines(saved)[2]).toContain("Added on this iPhone");
  for (const bad of [
    "private text",
    "constructor",
    "__proto__",
    {},
    undefined,
  ]) {
    trace.familiarIssue = bad;
    const legacy = auditReport({ trace }, {}, original, final);
    expect(legacy.familiar).toEqual({ reason: "rejected", local: "added" });
    expect(
      readAudit(
        JSON.stringify({
          audit: { ...legacy, familiar: { ...legacy.familiar, issue: bad } },
        }),
      ),
    ).toEqual(legacy);
  }
});
