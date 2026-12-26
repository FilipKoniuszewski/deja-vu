import type { ComparisonStatus } from "../recall/localComparison";
import { readChecks, checkLine, type Check } from "./reportChecks";
import { reportSections } from "../recall/reportSections";
import type { ReportContextV2 } from "../recall/reportContextV2";
import {
  minimumRatedSessions,
  minimumRatedDays,
} from "../recall/trainingSummary";

const sections = {
  training: "Training",
  recovery: "Recovery",
  familiar: "Something familiar",
} as const;
const reasons = {
  verified: "Verified",
  partial: "Some sentences failed verification",
  rejected: "Failed verification",
  omitted: "Available but not selected",
  unavailable: "No eligible evidence",
  insufficient: "Too few rated workouts",
  sample: "Too few workouts or distinct days to scan ratings",
  group: "No qualifying intensity group",
  incomplete: "Incomplete feedback",
};
const memoryIssues = {
  connection: "No specific connection to this morning",
  timing: "Timing did not match the recorded day",
  sentence: "Sentence could not stand alone",
  evidence: "Claim not supported by the selected day",
};
type Reason = keyof typeof reasons;
type Key = keyof typeof sections;
type Decision = {
  reason: Reason;
  checks?: Check[];
  comparison?: ComparisonStatus;
  issue?: keyof typeof memoryIssues;
  local?: "added" | "replaced" | "repeat" | "timeout";
};
export type Audit = Record<Key, Decision>;
const keys = Object.keys(sections) as Key[];
const outcomes = {
  completed: "Local comparison completed",
  deadline: "Local comparison reached the 3 s limit",
  failed: "Local comparison failed",
} satisfies Record<ComparisonStatus, string>;
const localLabels = {
  added: "Added on this iPhone",
  replaced: "Replaced on this iPhone",
  repeat: "Recent repeat skipped",
  timeout: "Local search incomplete",
};
function object(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}
function valid(key: unknown, labels: object): key is string {
  return typeof key === "string" && Object.hasOwn(labels, key);
}
function memoryIssue(key: Key, reason: unknown, value: unknown) {
  return key === "familiar" &&
    (reason === "rejected" || reason === "partial") &&
    valid(value, memoryIssues)
    ? { issue: value as keyof typeof memoryIssues }
    : {};
}
export function auditReport(
  raw: unknown,
  context: ReportContextV2,
  original: string,
  final: string,
  local?: { skipped?: Key[]; status: ComparisonStatus; checks?: Check[] },
) {
  const trace = object(object(raw).trace);
  const before = reportSections(original).sections,
    after = reportSections(final).sections;
  const audit = {} as Audit;
  for (const key of keys) {
    const reason = trace[key];
    if (!valid(reason, reasons)) return;
    const decision: Decision = {
      reason: reason as Reason,
      ...memoryIssue(key, reason, trace.familiarIssue),
    };
    if (key === "training" && reason === "unavailable") {
      const { ratedSessions, incompleteFeedbackRead } = context.coverage;
      if (incompleteFeedbackRead) decision.reason = "incomplete";
      else if (ratedSessions == null) decision.reason = "sample";
      else
        decision.reason =
          ratedSessions < minimumRatedSessions ? "insufficient" : "group";
    }
    const a = before.find((s) => s.title === sections[key]),
      b = after.find((s) => s.title === sections[key]);
    if (b && (!a || a.body !== b.body || a.detail !== b.detail))
      decision.local = a ? "replaced" : "added";
    else if (local?.skipped?.includes(key)) decision.local = "repeat";
    if (key === "training" && local) decision.comparison = local.status;
    const checks = key === "training" && readChecks(local?.checks);
    if (checks) decision.checks = checks;
    audit[key] = decision;
  }
  return audit;
}
export function readAudit(raw: string | null): Audit | undefined {
  if (!raw) return;
  try {
    const saved = object(JSON.parse(raw)).audit;
    if (!saved) return;
    const audit = {} as Audit;
    for (const key of keys) {
      const { reason, local, issue, comparison } = object(object(saved)[key]);
      if (
        !valid(reason, reasons) ||
        (local !== undefined && !valid(local, localLabels))
      )
        return;
      const checks =
        key === "training" && readChecks(object(object(saved)[key]).checks);
      audit[key] = {
        ...memoryIssue(key, reason, issue),
        ...(checks && { checks }),
        ...(key === "training" && valid(comparison, outcomes)
          ? { comparison: comparison as ComparisonStatus }
          : {}),
        reason: reason as Reason,
        ...(local ? { local: local as Decision["local"] } : {}),
      };
    }
    return audit;
  } catch {
    return;
  }
}
export function auditLines(audit: Audit) {
  const lines = keys.map((k) => {
    const { reason, local, issue } = audit[k];
    const minimum =
      reason === "insufficient" || reason === "group" || reason === "sample"
        ? " (minimum " +
          minimumRatedSessions +
          " ratings across " +
          minimumRatedDays +
          " days in one intensity group)"
        : "";
    return [
      sections[k],
      reasons[reason] + minimum,
      issue && memoryIssues[issue],
      local && localLabels[local],
    ]
      .filter(Boolean)
      .join(" · ");
  });
  if (audit.training.comparison)
    lines.push(outcomes[audit.training.comparison]);
  return lines.concat((audit.training.checks ?? []).map(checkLine));
}
