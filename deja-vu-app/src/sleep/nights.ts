export type Sample = {
  start: number;
  end: number;
  name: string;
  bundle: string;
  value: number;
};

export function windows(now: Date) {
  return Array.from({ length: 7 }, (_, offset) => {
    const day = now.getDate() - offset;
    const local = (d: number, h: number) =>
      new Date(now.getFullYear(), now.getMonth(), d, h).getTime();
    return {
      start: local(day - 1, 18),
      end: Math.min(+now, local(day, 12)),
      date: local(day, 0),
    };
  });
}

// HealthKit sleepAnalysis values for unspecified, core, deep and REM sleep.
const asleep = new Set([1, 3, 4, 5]);
const minute = 60_000;

function longestBlock(samples: Sample[]) {
  let total = 0,
    best = 0,
    lastEnd = 0;
  for (const { start, end } of samples.sort((a, b) => a.start - b.start)) {
    if (start - lastEnd > 90 * minute) total = 0;
    total += Math.max(0, end - Math.max(lastEnd, start));
    lastEnd = Math.max(lastEnd, end);
    best = Math.max(best, total);
  }
  return best;
}

export function nights(samples: Sample[], now: Date) {
  return windows(now).map(({ start, end, date }) => {
    const groups = new Map<string, Sample[]>();
    for (const sample of samples) {
      if (!asleep.has(sample.value)) continue;
      const from = Math.max(start, sample.start),
        to = Math.min(end, sample.end);
      if (!(from < to)) continue;
      const group = groups.get(sample.bundle) ?? [];
      group.push({ ...sample, start: from, end: to });
      groups.set(sample.bundle, group);
    }
    const candidates = Array.from(groups, ([bundle, group]) => {
      const name = group[0].name;
      const priority = /autosleep/i.test(bundle + " " + name)
        ? 2
        : bundle.startsWith("com.apple.")
          ? 1
          : 0;
      return { name, bundle, priority, ms: longestBlock(group) };
    }).filter((x) => x.priority > 0);
    candidates.sort(
      (a, b) =>
        b.priority - a.priority ||
        b.ms - a.ms ||
        a.bundle.localeCompare(b.bundle),
    );
    const selected = candidates[0];
    return {
      date,
      source: selected?.name ?? null,
      minutes: selected ? Math.round(selected.ms / minute) : null,
    };
  });
}
