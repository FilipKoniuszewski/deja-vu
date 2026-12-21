import { cases, facts } from "../../private/__tests__/fixtures/verification";

type Example = {
  group: string;
  evidence: string;
  claim: string;
  supported: boolean;
};

// Cross each claim with both contexts. A shortcut using either side alone
// cannot beat 50%. Reserve different wording and values for the challenge.
export function contrasts(test: boolean) {
  const rows: Example[] = [];
  function pair(group: string, a: string, b: string, x: string, y: string) {
    for (const [i, evidence] of [a, b].entries())
      for (const [j, claim] of [x, y].entries())
        rows.push({ group, evidence, claim, supported: i === j });
  }
  for (let i = 0; i < (test ? 8 : 32); i++) {
    const n = (test ? 75 : 40) + i;
    const m = n + 1;
    const k = 1 + (i % 4);
    const total = 6 + Math.floor(i / 4) + (test ? 16 : 0);
    const other = total - k;
    const reading = (v: number) =>
      test
        ? `Your waking HRV measured ${v} ms.`
        : `You recorded an HRV of ${v} ms.`;
    pair(
      "value",
      `morning HRV of ${n} ms. resting heart rate of ${m} bpm.`,
      `morning HRV of ${m} ms. resting heart rate of ${n} bpm.`,
      reading(n),
      reading(m),
    );
    pair(
      "unit",
      `morning HRV of ${n} ms.`,
      `resting heart rate of ${n} bpm.`,
      test ? `Your HRV reading was ${n} ms.` : `You measured HRV at ${n} ms.`,
      test
        ? `Your resting pulse measured ${n} bpm.`
        : `You measured a resting heart rate of ${n} bpm.`,
    );
    const direction = (v: number) =>
      `HRV rose on ${v} of ${total} paired mornings. HRV fell on ${total - v} of ${total} paired mornings.`;
    if (k !== other)
      pair(
        "direction",
        direction(k),
        direction(other),
        test
          ? `On ${k} of ${total} paired mornings, HRV increased.`
          : `HRV rose on ${k} of ${total} paired mornings.`,
        test
          ? `On ${k} of ${total} paired mornings, HRV decreased.`
          : `HRV fell on ${k} of ${total} paired mornings.`,
      );
    const after = (days: number, a: number, b: number) =>
      `${days} days later, HRV rose on ${k} of ${a} paired days. Energy rose on ${k} of ${b} paired days.`;
    const claim = (days: number, count: number) =>
      test
        ? `After ${days} days you had higher HRV in ${k} of ${count} comparisons.`
        : `HRV was higher ${days} days later on ${k} of ${count} paired days.`;
    pair(
      "denominator",
      after(3, total, total + 1),
      after(3, total + 1, total),
      claim(3, total),
      claim(3, total + 1),
    );
    pair(
      "window",
      after(3, total, total + 2),
      after(7, total, total + 2),
      claim(3, total),
      claim(7, total),
    );
    const sessions = (v: number) =>
      test
        ? `You logged ${v} separate workouts.`
        : `You recorded ${v} workouts in total.`;
    pair(
      "workouts",
      `${total} workouts across ${k} days.`,
      `${total + 8} workouts across ${k} days.`,
      sessions(total),
      sessions(total + 8),
    );
  }
  return rows;
}

// Use the original Today/History split to fit MiniLM's context window.
// Keep every fact in the selected section, including distractors.
export function pilot(): Example[] {
  return cases.flatMap((c, i) => {
    const all = [...facts(c.name, c.notes, c.recovery).values()];
    return (["today", "history"] as const).flatMap((section) => {
      const evidence = all
        .filter((x) => (x.section === "context") === (section === "today"))
        .map(({ fact, detail, note }) =>
          [fact, detail, note].filter(Boolean).join(" "),
        )
        .join(". ");
      return c[section].map(([claim, supported]) => ({
        group: "case-" + i,
        evidence,
        claim,
        supported,
      }));
    });
  });
}

if (import.meta.main)
  console.log(
    JSON.stringify({
      train: contrasts(false),
      challenge: contrasts(true),
      pilot: pilot(),
    }),
  );
