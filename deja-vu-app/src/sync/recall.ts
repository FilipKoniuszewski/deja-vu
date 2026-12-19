import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import { memoryChoice } from "./permission";
import type { morningSync } from "./store";
import type { Vault } from "../pairing/client";
import { tokenKey } from "../pairing/origin";
import { readConsent } from "../pairing/privacy";

type Queue = ReturnType<typeof morningSync>;
type Row = Awaited<ReturnType<Queue["indexed"]>>[number];
type Ref = Pick<Row, "id" | "revision">;
const ref = ({ id, revision }: Row): Ref => ({ id, revision });
export type Exchange = (body: object) => Promise<unknown>;

export async function findMemory(
  queue: Queue,
  read: (day: string) => Promise<Entry | null>,
  vault: Vault,
  origin: string,
  date: number,
  cutoff: Date,
  note: string,
  exchange: Exchange,
  signal: AbortSignal,
) {
  const choice = await memoryChoice(vault);
  if (choice?.mode !== "on" || choice.owner !== tokenKey(origin)) return;
  async function permitted() {
    const active = await memoryChoice(vault);
    return (
      active?.mode === "on" &&
      active.scope === choice?.scope &&
      active.owner === choice.owner &&
      (await readConsent(origin, vault)).notes &&
      !signal.aborted
    );
  }
  const day = localDay(new Date(date));
  const rows = await queue.indexed(day);
  function window(row: Row) {
    const start = +new Date(row.day + "T00:00:00");
    const limit = new Date(start).setHours(
      cutoff.getHours(),
      cutoff.getMinutes(),
      cutoff.getSeconds(),
      cutoff.getMilliseconds(),
    );
    return { start, limit: Math.min(limit, new Date(start).setHours(12)) };
  }
  async function resolve(row: Row) {
    const { start, limit } = window(row);
    const entry = await read(row.day);
    if (
      eligibleMorning(entry, start, limit) &&
      entry.note.trim() &&
      entry.recordedAt === row.recordedAt &&
      entry.updatedAt === row.updatedAt &&
      (await queue.dayFor(row.id, row.revision)) === row.day
    )
      return { date: start, note: entry.note, scores: entry.scores };
  }
  const today = rows.find((r) => r.day === day);
  const earlier = rows
    .filter((r) => r.day < day && Date.parse(r.updatedAt) <= window(r).limit)
    .slice(0, 700);
  if (
    !today ||
    !earlier.length ||
    (await resolve(today))?.note !== note ||
    !(await permitted())
  )
    return;
  const { candidates } = (await exchange({
    operation: "search",
    scope: choice.scope,
    current: ref(today),
    candidates: earlier.map(ref),
  })) as { candidates: Ref[] };
  if (
    !Array.isArray(candidates) ||
    !candidates.length ||
    candidates.length > 5 ||
    new Set(candidates.map((r) => r.id)).size !== candidates.length ||
    signal.aborted
  )
    return;
  const selected = candidates.map((c) =>
    earlier.find((r) => r.id === c.id && r.revision === c.revision),
  );
  const entries = await Promise.all(selected.map((r) => r && resolve(r)));
  if (entries.some((e) => !e) || !(await permitted())) return;
  const { index } = (await exchange({
    operation: "verify",
    current: note,
    candidates: entries.map((e) => e!.note),
  })) as { index: number | null };
  if (
    index == null ||
    !Number.isInteger(index) ||
    !selected[index] ||
    !(await permitted()) ||
    (await resolve(today))?.note !== note
  )
    return;
  return resolve(selected[index]);
}
