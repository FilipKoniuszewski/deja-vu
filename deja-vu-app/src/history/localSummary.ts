import { signedPercent } from "../recall/baselineContext";
import type { DailyPreview } from "../recall/dailyReport";
import { experienceDate } from "../recall/dailyExperience";

// Keep only the rendered observations. Never serialize the search or check-in.
export function localSummary(preview: DailyPreview) {
  const { headline, workoutSummary, training, recovery, averageHrv, baseline } =
    preview;
  const sections = [
    [headline, preview.checkInSummary, workoutSummary]
      .filter(Boolean)
      .join("\n"),
  ];
  if (preview.experience)
    sections.push(
      [
        "One experience",
        experienceDate(preview.experience),
        preview.experience.body,
      ].join("\n"),
    );
  if (training) sections.push("Training\n" + training);
  if (recovery) sections.push("The next morning\n" + recovery);
  if (averageHrv) {
    const pairs = preview.hrvPairCount
      ? " · " + preview.hrvPairCount + " pairs"
      : "";
    const lines = [
      "HRV" + pairs,
      "Average change by the next morning " + averageHrv,
    ];
    if (baseline)
      lines.push(
        "Vs. your prior 28-day average · " + baseline.count + " dates",
        "Similar morning " +
          signedPercent(baseline.before) +
          " → Next morning " +
          signedPercent(baseline.after),
      );
    sections.push(lines.join("\n"));
  }
  return sections.join("\n\n");
}
