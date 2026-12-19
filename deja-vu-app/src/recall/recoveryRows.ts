type Row = { label: string; text: string; arrow?: string };

const groups = {
  "single-workout": "After similar mornings with one workout",
  "multiple-workout": "After similar mornings with multiple workouts",
  "low-load": "After similar low-load days",
  "typical-load": "After similar typical-load days",
  "high-load": "After similar high-load days",
  matched: "After similar mornings",
};

// Only shorten complete, unqualified statements. Keep other verified prose intact.
function comparison(text: string, days: string) {
  const match = text.match(
    /^(?:Your )?(HRV|Energy|Motivation|Soreness) was (higher|lower|unchanged) (?:([37]) days after|on|in) (\d+ of \d+) ((?:matched )?(single-workout|multiple-workout|low-load|typical-load|high-load|matched) (?:days|mornings))\.$/i,
  );
  if (!match || (match[3] && match[3] !== days)) return;
  const [, metric, rawDirection, , count, population, key] = match;
  const direction = rawDirection.toLowerCase();
  const subject =
    metric.toUpperCase() === "HRV"
      ? "HRV"
      : metric[0].toUpperCase() + metric.slice(1);
  return {
    group: groups[key.toLowerCase() as keyof typeof groups],
    arrow: direction === "higher" ? "↗" : direction === "lower" ? "↘" : "→",
    phrase: subject + " was " + direction,
    count,
    population,
  };
}

export function recoveryRows(body: string) {
  const lines = body.split("\n");
  const rows: Row[] = [];
  if (!/^[37] days later · /.test(lines[0]))
    rows.push({ label: "Next morning", text: lines.shift()! });
  if (!lines.length) return;
  const later = [];
  for (const line of lines) {
    const parts = line.match(/^([37]) days later · (.+)$/);
    if (!parts) return;
    const [, days, text] = parts;
    later.push({
      label: days + " days later",
      text,
      value: comparison(text, days),
    });
  }
  const firstGroup = later[0].value?.group;
  const group =
    !rows.length &&
    later.length > 1 &&
    later.every((item) => item.value?.group === firstGroup)
      ? firstGroup
      : undefined;
  for (const { label, text, value } of later) {
    if (!value) rows.push({ label, text });
    else
      rows.push({
        label,
        arrow: value.arrow,
        text: group
          ? `${value.phrase} in ${value.count} cases.`
          : `${value.phrase} on ${value.count} ${value.population}.`,
      });
  }
  return { group, rows };
}
