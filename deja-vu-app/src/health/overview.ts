import { changePercent } from "./baseline";
import type { RecentLoad } from "./recentLoad";

function signed(value: number) {
  return value > 0 ? "+" + value : value < 0 ? "−" + Math.abs(value) : "0";
}

export function overviewComparison(
  value: number | null,
  mean: number | null,
  unit: "sleep" | "ms" | "bpm",
) {
  if (value === null || mean === null || mean <= 0) return null;
  if (unit === "sleep") {
    const minutes = Math.round(mean);
    return {
      average: Math.floor(minutes / 60) + " h " + (minutes % 60) + " min",
      difference: signed(value - minutes) + " min",
    };
  }
  const average = Math.round(mean * 10) / 10;
  return {
    average: average + " " + unit,
    difference:
      unit === "ms"
        ? signed(changePercent(value, mean)!) + "%"
        : signed(Math.round((value - average) * 10) / 10) + " bpm",
  };
}

export function weeklyLoadText(load: RecentLoad | null) {
  if (!load) return { score: null, detail: "Unavailable" };
  const { week, change } = load;
  if (!week.sessions) return { score: null, detail: "No workouts recorded" };
  if (week.points === null)
    return { score: null, detail: "Check zones and HR data" };

  const score = Math.round(week.points) + " pts";
  const details: string[] = [];
  if (!week.complete) {
    details.push(
      "Based on " + week.measured + " of " + week.sessions + " workouts",
    );
  } else if (change !== null) {
    details.push(
      change === 0
        ? "0% vs 4-week avg"
        : Math.abs(change) +
            "% " +
            (change > 0 ? "above" : "below") +
            " 4-week avg",
    );
  }
  if (week.estimated) details.push("Estimated load");
  else if (change !== null && load.estimatedChange)
    details.push("Estimated average");
  return { score, detail: details.join(" · ") };
}
