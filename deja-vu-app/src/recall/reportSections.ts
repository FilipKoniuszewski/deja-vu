import { averageZoneLabel } from "./trainingSummary";
import type { ReportContextV2 } from "./reportContextV2";

const headings = {
  training: "Training",
  recovery: "Recovery",
  familiar: "Something familiar",
} as const;
const keys = Object.keys(headings) as (keyof typeof headings)[];

function sentences(value: unknown, max: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= max &&
    value.every(
      (s) =>
        typeof s === "string" &&
        s.trim() &&
        s.length <= 500 &&
        !/[\r\n]/.test(s),
    )
  );
}

export const memoryDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

// Render the local date once, so changing time zone cannot shift a saved memory.
// The writer cannot supply a heading or date line because sentences exclude newlines.
// History can display the exact saved text without a schema migration.
export function reportText(
  raw: unknown,
  id: string,
  facts: ReportContextV2,
  dates: ReadonlyMap<string, number>,
  reference: number,
) {
  if (!raw || typeof raw !== "object") return;
  const data = raw as Record<string, unknown>;
  if (data.id !== id || data.similarMornings !== facts.similarMornings) return;
  if ("limited" in data) {
    if (
      data.limited !== true ||
      !sentences(data.context, 1) ||
      data.context.length !== 1 ||
      !keys.every((key) => sentences(data[key], 0)) ||
      ["today", "history", "familiarSource", "day3", "day7"].some(
        (key) => key in data,
      )
    )
      return;
    // Describe the search boundary, never the absence of an experience.
    const n = facts.similarMornings;
    const summary =
      n === 1
        ? "The one similar morning offered no clear comparison for today."
        : "No close comparison stood out among " + n + " similar mornings.";
    return data.context[0] + "\n\n" + summary;
  }
  if ("today" in data || "history" in data) {
    if (
      ["context", "day3", "day7", "familiarSource", ...keys].some(
        (k) => k in data,
      )
    )
      return;
    const { today, history } = data;
    if (
      sentences(today, 8) &&
      sentences(history, 8) &&
      today.length &&
      history.length &&
      today.length + history.length <= 8
    )
      return today.join(" ") + "\n\n" + history.join(" ");
    return;
  }
  if (!sentences(data.context, 1) || data.context.length !== 1) return;
  const recovery =
    !!facts.nextMorning.hrv || facts.nextMorning.ratings.length > 0;
  const available = {
    training: !!facts.training,
    recovery,
    familiar:
      !!facts.recalled ||
      !!facts.localMemories?.length ||
      (!facts.training && !recovery && facts.experiences.length > 0),
  };
  const paragraphs = [data.context[0]];
  for (const key of keys) {
    const lines = data[key];
    if (!sentences(lines, 2)) return;
    if (key === "recovery") {
      if (lines.length && !recovery) return;
      const parts = lines.length ? [lines.join(" ")] : [];
      for (const horizon of [3, 7] as const) {
        const later = data["day" + horizon];
        if (later === undefined) continue;
        if (!sentences(later, 1)) return;
        if (!later.length) continue;
        if (!facts.followUps?.some((f) => f.horizon === horizon)) return;
        parts.push(horizon + " days later · " + later[0]);
      }
      if (parts.length)
        paragraphs.push([headings.recovery, ...parts].join("\n"));
      continue;
    }
    if (!lines.length) {
      if (key === "familiar" && data.familiarSource !== undefined) return;
      continue;
    }
    if (!available[key]) return;
    if (key === "familiar") {
      const source = data.familiarSource;
      if (typeof source !== "string") return;
      const eligible =
        source === "memory"
          ? !!facts.recalled
          : facts.localMemories?.length
            ? facts.localMemories.some((m) => m.source === source)
            : !facts.recalled && facts.experiences[0]?.source === source;
      const date = dates.get(source);
      if (
        !eligible ||
        date === undefined ||
        !Number.isFinite(date) ||
        date !== new Date(date).setHours(0, 0, 0, 0) ||
        date >= new Date(reference).setHours(0, 0, 0, 0)
      )
        return;
      paragraphs.push(
        [
          headings[key],
          memoryDate.format(date) + " · One experience",
          lines.join(" "),
        ].join("\n"),
      );
    } else paragraphs.push(headings[key] + "\n" + lines.join(" "));
  }
  if (paragraphs.length > 1) return paragraphs.join("\n\n");
}

export function reportSections(text: string) {
  const [context, ...past] = text.split("\n\n");
  const sections = past.map((paragraph) => {
    const key = keys.find((k) => paragraph.startsWith(headings[k] + "\n"));
    if (!key) return { title: "Looking back", body: paragraph };
    const body = paragraph.slice(headings[key].length + 1);
    const split = body.indexOf("\n");
    if (key === "familiar" && split > 0)
      return {
        title: headings[key],
        detail: body.slice(0, split),
        body: body.slice(split + 1),
      };
    return { title: headings[key], body };
  });
  return { context, sections };
}

// Older dated reports also carry the local calendar day in their saved heading.
// Only accept the exact app-generated line, never a date from the narrative.
export function familiarDay(detail: string | undefined) {
  const parts = detail?.match(
    /^[A-Za-z]{3}, (\d{1,2}) ([A-Za-z]+) (\d{4}) · One experience$/,
  );
  if (!parts) return;
  for (let month = 0; month < 12; month++) {
    const date = new Date(Number(parts[3]), month, Number(parts[1]));
    if (memoryDate.format(date) + " · One experience" === detail) return +date;
  }
}

// The writer sees only the harder-than-expected count. Use the complete
// local distribution when that count is zero. Keep the same dated sample.
export function describeRatings(
  text: string,
  data: ReportContextV2["training"],
) {
  if (!data || data.difficulty["Harder than expected"] !== 0) return text;
  const section = reportSections(text).sections.find(
    (s) => s.title === "Training",
  );
  if (
    !section ||
    !/\b(harder|difficulty|more difficult|tougher|more challenging)\b/i.test(
      section.body,
    )
  )
    return text;
  const same = data.difficulty["As expected"],
    easier = data.difficulty["Easier than expected"];
  const n = data.coverage.total;
  if (!n || same + easier !== n) return text;
  const sample =
    "rated workouts with a " +
    averageZoneLabel(data.intensity) +
    " across " +
    data.ratedDays +
    " days with similar mornings";
  const description =
    same && easier
      ? "Of the " +
        n +
        " " +
        sample +
        ", " +
        same +
        " felt as expected and " +
        easier +
        " felt easier than expected."
      : "All " +
        n +
        " " +
        sample +
        " felt " +
        (same ? "as expected." : "easier than expected.");
  const caveat = data.coverage.reasons.includes("estimated")
    ? " Some intensity levels were estimated."
    : "";
  return text.replace(
    "\n\nTraining\n" + section.body,
    "\n\nTraining\n" + description + caveat,
  );
}
