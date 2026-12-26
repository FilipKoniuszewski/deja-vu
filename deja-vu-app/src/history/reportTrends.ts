import { readSources } from "../recall/reportSources";
import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import { familiarDay, reportSections } from "../recall/reportSections";
import { recentObservations } from "../recall/yearHistory";
import { savedTrainingTopic } from "./reportChecks";
import { readAudit } from "./reportAudit";

type Row = { id: string; day: string; text: string; sourceDays: string | null };
export type Trends = ReturnType<typeof reportTrends>;
// Newest saved AI report per day, newest first. Five extra dates supply
// the comparison window for the earliest of the fourteen measured days.
export function reportTrends(rows: Row[]) {
  const measured = rows.slice(0, 14);
  if (measured.length < 2) return;
  const comparison = { completed: 0, deadline: 0, failed: 0 };
  const topics = new Set<string>();
  let withTopic = 0;
  let bothSourced = 0,
    additionalDates = 0;
  let training = 0,
    recovery = 0,
    memories = 0,
    repeats = 0,
    checked = 0,
    filtered = 0;
  for (const [index, row] of measured.entries()) {
    const first = localDay(
      new Date(shiftDay(+new Date(row.day + "T00:00:00"), -5)),
    );
    const past = recentObservations(
      rows.slice(index + 1).filter((r) => r.day >= first && r.day < row.day),
    );
    const { sections } = reportSections(row.text);
    const workout = sections.find((s) => s.title === "Training");
    const next = sections.find((s) => s.title === "Recovery");
    const memory = sections.find((s) => s.title === "Something familiar");
    const date = familiarDay(memory?.detail);
    if (workout) training++;
    if (next) recovery++;
    if (memory) memories++;
    const audit = readAudit(row.sourceDays);
    const sources = workout && readSources(row.sourceDays, row.day);
    const checks = audit?.training.checks;
    const topic =
      workout && checks && savedTrainingTopic(checks, sources?.Training);
    if (topic) {
      withTopic++;
      topics.add(topic);
    }
    if (next && sources?.Training?.length && sources.Recovery?.length) {
      bothSourced++;
      const dates = new Set(sources.Training.flatMap((g) => g.days));
      if (sources.Recovery.some((g) => g.days.some((d) => !dates.has(d))))
        additionalDates++;
    }
    if (
      (workout && past.training(workout.body)) ||
      (next && past.recovery(next.body)) ||
      (memory && date !== undefined && past.repeated(date, memory.body))
    )
      repeats++;
    if (audit) {
      checked++;
      const status = audit.training.comparison;
      if (status) comparison[status]++;
      if (
        Object.values(audit).some(
          (d) => d.reason === "partial" || d.reason === "rejected",
        )
      )
        filtered++;
    }
  }
  return {
    id: measured[0].id,
    days: measured.length,
    training,
    recovery,
    memories,
    repeats,
    checked,
    filtered,
    comparison,
    withTopic,
    distinctTopics: topics.size,
    bothSourced,
    additionalDates,
  };
}
export function trendText(t: NonNullable<Trends>) {
  const { completed, deadline, failed } = t.comparison;
  const attempts = completed + deadline + failed;
  const coverage = [
    `Latest AI report on each of ${t.days} days.`,
    `Training appeared on ${t.training}, Recovery on ${t.recovery} and Something familiar on ${t.memories}.`,
  ];
  const variety = [
    `${t.repeats} of ${t.days} reports reused a section or memory date from the previous 5 days.`,
  ];
  if (t.withTopic)
    variety.push(
      `Training covered ${t.distinctTopics} ${t.distinctTopics === 1 ? "topic" : "topics"} across ${t.withTopic} ${t.withTopic === 1 ? "report" : "reports"} with a known sport and comparison.`,
    );
  const diagnostics = [];
  if (t.checked)
    diagnostics.push(
      `Verification removed content in ${t.filtered} of ${t.checked} reports with diagnostics.`,
    );
  if (attempts)
    diagnostics.push(
      `Local comparisons finished in ${completed} of ${attempts} tracked reports.`,
      `3 s limit reached in ${deadline}. Errors in ${failed}.`,
    );
  if (t.bothSourced)
    diagnostics.push(
      `Recovery included a source date outside Training in ${t.additionalDates} of ${t.bothSourced} reports with dates for both sections.`,
    );
  return [coverage, variety, diagnostics]
    .filter((group) => group.length)
    .map((group) => group.join(" "))
    .join("\n\n");
}
