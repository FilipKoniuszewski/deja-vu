type Reading = {
  startDate: Date;
  quantity: number;
  sourceRevision: { source: { bundleIdentifier: string; name: string } };
};

// Keep a single source per metric and day so mirrored readings do not get two votes.
function selectSource(
  samples: readonly Reading[],
  start: number,
  end: number,
  now: number,
) {
  const groups = new Map<string, Reading[]>();
  for (const sample of samples) {
    const time = +sample.startDate;
    if (
      !(time >= start && time < end && time <= now) ||
      !Number.isFinite(sample.quantity) ||
      sample.quantity <= 0
    )
      continue;
    const id = sample.sourceRevision.source.bundleIdentifier;
    const group = groups.get(id) ?? [];
    group.push(sample);
    groups.set(id, group);
  }
  const apple = (id: string) => Number(id.startsWith("com.apple."));
  const ranked = [...groups].sort(
    ([a, x], [b, y]) =>
      apple(b) - apple(a) || y.length - x.length || a.localeCompare(b),
  );
  return ranked[0]?.[1] ?? [];
}

export function heartMetrics(
  date: number,
  now: Date,
  variability: readonly Reading[],
  resting: readonly Reading[],
) {
  const six = new Date(date).setHours(6);
  const tomorrow = new Date(date).setHours(24);
  const values = selectSource(variability, date, six, +now);
  const latest = selectSource(resting, date, tomorrow, +now).sort(
    (a, b) => +b.startDate - +a.startDate,
  )[0];
  return {
    hrv: values.length
      ? Math.round(
          values.reduce((sum, r) => sum + r.quantity, 0) / values.length,
        )
      : null,
    count: values.length,
    hrvSource: values[0]?.sourceRevision.source.name,
    resting: latest ? Math.round(latest.quantity) : null,
    restingSource: latest?.sourceRevision.source.name,
    partial: +now < six,
  };
}
