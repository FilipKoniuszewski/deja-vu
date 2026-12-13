export type Morning = {
  date: string;
  hrv: number;
  sleep: number; // minutes
  outcome: "target" | "below" | "rest";
};

export function compare(today: Omit<Morning, "outcome">, history: Morning[]) {
  const distance = (day: Morning) =>
    Math.abs(day.hrv - today.hrv) / 5 + Math.abs(day.sleep - today.sleep) / 30;

  const matches = history
    .filter(
      (day) =>
        day.date < today.date &&
        Math.abs(day.hrv - today.hrv) <= 5 &&
        Math.abs(day.sleep - today.sleep) <= 30,
    )
    .sort((a, b) => distance(a) - distance(b) || b.date.localeCompare(a.date));

  return {
    today,
    matches,
    trained: matches.filter((day) => day.outcome !== "rest").length,
    reached: matches.filter((day) => day.outcome === "target").length,
  };
}

export const demo = compare({ date: "2026-12-13", hrv: 48, sleep: 385 }, [
  { date: "2026-12-06", hrv: 49, sleep: 380, outcome: "target" },
  { date: "2026-11-25", hrv: 45, sleep: 390, outcome: "below" },
  { date: "2026-11-17", hrv: 52, sleep: 365, outcome: "rest" },
  { date: "2026-11-08", hrv: 48, sleep: 400, outcome: "target" },
  { date: "2026-10-29", hrv: 46, sleep: 362, outcome: "target" },
  { date: "2026-10-12", hrv: 61, sleep: 430, outcome: "below" },
]);
