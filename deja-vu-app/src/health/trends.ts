export function plot(
  values: readonly (number | null)[],
  width: number,
  height: number,
  minSpan: number,
) {
  const present = values.filter((value): value is number => value !== null);
  if (!present.length) return null;
  const low = Math.min(...present),
    high = Math.max(...present);
  const span = Math.max(minSpan, high - low);
  const mid = (low + high) / 2;
  const step = width / values.length;
  const points = values.map((value, i) =>
    value === null
      ? null
      : {
          x: (i + 0.5) * step,
          y: height * (0.5 - (value - mid) / span),
        },
  );
  const segments = points.flatMap((p, i) => {
    const next = points[i + 1];
    if (!p || !next) return [];
    const dx = next.x - p.x,
      dy = next.y - p.y;
    const length = Math.hypot(dx, dy);
    return [
      {
        index: i,
        left: (p.x + next.x - length) / 2,
        top: (p.y + next.y) / 2 - 1,
        width: length,
        angle: Math.atan2(dy, dx),
      },
    ];
  });
  return { low, high, points, segments };
}
