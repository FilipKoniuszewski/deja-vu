import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import { familiarDay, reportSections } from "../recall/reportSections";
import { recentObservations } from "../recall/yearHistory";
import { readAudit } from "./reportAudit";

type Row = { id: string; day: string; text: string; sourceDays: string | null };
export type Trends = ReturnType<typeof reportTrends>;
// Newest saved AI report per day, newest first. Five extra dates supply
// the comparison window for the earliest of the fourteen measured days.
export function reportTrends(rows: Row[]) {
  const measured = rows.slice(0, 14);
  if (measured.length < 2) return;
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
      rows
        .slice(index + 1)
        .filter((r) => r.day >= first && r.day < row.day)
        .map((r) => r.text),
    );
    const { sections } = reportSections(row.text);
    const workout = sections.find((s) => s.title === "Training");
    const next = sections.find((s) => s.title === "Recovery");
    const memory = sections.find((s) => s.title === "Something familiar");
    const date = familiarDay(memory?.detail);
    if (workout) training++;
    if (next) recovery++;
    if (memory) memories++;
    if (
      (workout && past.training(workout.body)) ||
      (next && past.recovery(next.body)) ||
      (memory && date !== undefined && past.repeated(date, memory.body))
    )
      repeats++;
    const audit = readAudit(row.sourceDays);
    if (audit) {
      checked++;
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
  };
}
export function trendText(t: NonNullable<Trends>) {
  return (
    "Latest AI report on each of " +
    t.days +
    " days. Training appeared on " +
    t.training +
    ", Recovery on " +
    t.recovery +
    " and Something familiar on " +
    t.memories +
    ". " +
    t.repeats +
    " of " +
    t.days +
    " reports reused a section or memory date from the previous 5 days." +
    (t.checked
      ? " Verification removed content in " +
        t.filtered +
        " of " +
        t.checked +
        " reports with diagnostics."
      : "")
  );
}
