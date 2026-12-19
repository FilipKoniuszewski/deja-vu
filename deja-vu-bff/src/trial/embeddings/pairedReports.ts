import { noteTrialContext } from "../../../../deja-vu-app/scripts/reportNotes";
import { report } from "../../private/report";
import { localDay } from "../../private/limits";
import { trial, history, queries, expected } from "./heldOut";

// Freeze the previously checked shortlist. No second embedding or selection call.
export function pair(i: 0 | 1, enabled: boolean) {
  const base = noteTrialContext("twoSessions", true);
  const scores = { energy: 2, rested: 3, motivation: 4, soreness: 1 };
  const recalled = {
    note: history[expected[i]!],
    scores,
    sleepMinutes: 410,
    hrvMs: 58,
    restingBpm: 51,
    recordedSessions: i === 0 ? 1 : null,
    workouts:
      i === 0
        ? [
            {
              activity: "Walking",
              difficulty: "Easier than expected",
              satisfaction: "Satisfied",
            },
          ]
        : [],
    nextScores: { ...scores, energy: i === 0 ? 4 : 1 },
  };
  return {
    ...base,
    reference: { ...base.reference, note: queries[i] },
    ...(enabled ? { recalled } : {}),
  };
}

if (import.meta.main) {
  const { store, provider, token } = trial();
  provider.limits.manual = 4;
  const day = localDay(new Date());
  try {
    for (const i of [0, 1] as const)
      for (const enabled of i === 0 ? [false, true] : [true, false]) {
        const before = store.stats(0).usage;
        const start = performance.now();
        const result = await report(
          new Request("https://fictional.local", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: crypto.randomUUID(),
              day,
              mode: "manual",
              consent: { reports: true, notes: true, verification: true },
              context: pair(i, enabled),
            }),
          }),
          store,
          provider,
          token,
        );
        const { context, training, recovery, familiar } = await result.json();
        const usage = store.stats(0).usage;
        console.log(
          JSON.stringify({
            i,
            enabled,
            status: result.status,
            ms: Math.round(performance.now() - start),
            nanoUsd: usage.costNanoUsd - before.costNanoUsd,
            context,
            training,
            recovery,
            familiar,
          }),
        );
        if (!result.ok) throw Error("Stop on incomplete report");
      }
  } finally {
    console.log(store.stats(0).usage);
    store.close();
  }
}
