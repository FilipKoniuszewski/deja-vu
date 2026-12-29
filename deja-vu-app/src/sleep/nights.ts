export type Sample = {
  start: number;
  end: number;
  name: string;
  bundle: string;
  value: number;
};

export function windows(now: Date, count = 7, cutoff?: Date) {
  return Array.from({ length: count }, (_, offset) => {
    const day = now.getDate() - offset;
    const local = (d: number, h: number) =>
      new Date(now.getFullYear(), now.getMonth(), d, h).getTime();
    return {
      start: local(day - 1, 18),
      end: Math.min(
        +now,
        local(day, 12),
        cutoff
          ? new Date(
              now.getFullYear(),
              now.getMonth(),
              day,
              cutoff.getHours(),
              cutoff.getMinutes(),
              cutoff.getSeconds(),
              cutoff.getMilliseconds(),
            ).getTime()
          : Infinity,
      ),
      date: local(day, 0),
    };
  });
}

// HealthKit sleepAnalysis values for unspecified, core, deep and REM sleep.
const asleep = new Set([1, 3, 4, 5]);
const minute = 60_000;

export type Interval = { start: number; end: number };

// An explicit awake interval from this same source overrides a broad asleep record.
function subtractAwake(samples: Sample[]) {
  const awake = samples.filter((s) => s.value === 2);
  let intervals: Interval[] = samples.filter((s) => asleep.has(s.value));
  for (const gap of awake) {
    intervals = intervals.flatMap(({ start, end }) => {
      if (end <= gap.start || start >= gap.end) return [{ start, end }];
      const parts: Interval[] = [];
      if (start < gap.start) parts.push({ start, end: gap.start });
      if (end > gap.end) parts.push({ start: gap.end, end });
      return parts;
    });
  }
  return intervals;
}

function longestBlock(samples: Interval[], wakeDate: number) {
  const blocks: { ms: number; intervals: Interval[] }[] = [];
  for (const { start, end } of samples.sort((a, b) => a.start - b.start)) {
    const block = blocks.at(-1);
    const last = block?.intervals.at(-1);
    if (!block || !last || start - last.end > 90 * minute) {
      blocks.push({ ms: end - start, intervals: [{ start, end }] });
    } else {
      block.ms += Math.max(0, end - Math.max(start, last.end));
      if (start > last.end) block.intervals.push({ start, end });
      else last.end = Math.max(last.end, end);
    }
  }
  // Keep the evening part of overnight sleep, but never let a separate
  // nap ending yesterday win by duration or source priority.
  return blocks
    .filter((block) => block.intervals.at(-1)!.end >= wakeDate)
    .sort((a, b) => b.ms - a.ms)[0];
}

export function nights(samples: Sample[], now: Date, count = 7, cutoff?: Date) {
  const ordered = samples
    .filter((s) => asleep.has(s.value) || s.value === 2)
    .sort((a, b) => a.start - b.start);
  let first = 0;
  return windows(now, count, cutoff)
    .reverse()
    .map(({ start, end, date }) => {
      while (first < ordered.length && ordered[first].end <= start) first++;
      const groups = new Map<string, Sample[]>();
      for (let i = first; i < ordered.length && ordered[i].start < end; i++) {
        const sample = ordered[i];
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
        return {
          name,
          bundle,
          priority,
          ...longestBlock(subtractAwake(group), date),
        };
      }).filter((x) => x.priority > 0 && x.ms > 0);
      candidates.sort(
        (a, b) =>
          b.priority - a.priority ||
          b.ms - a.ms ||
          a.bundle.localeCompare(b.bundle),
      );
      const selected = candidates[0];
      return {
        date,
        intervals: selected?.intervals ?? [],
        // Keep the boundary of this particular night, not the end of the batch.
        reachesLimit: selected?.intervals.at(-1)?.end === end,
        source: selected?.name ?? null,
        minutes: selected ? Math.round(selected.ms / minute) : null,
      };
    })
    .reverse();
}
