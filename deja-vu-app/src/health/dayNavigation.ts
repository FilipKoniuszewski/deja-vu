// Dates are displayed oldest first, with today at the right edge.
export function isHorizontalSwipe(dx: number, dy: number) {
  return Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.6;
}

export function dayAfterSwipe(
  index: number,
  count: number,
  dx: number,
  dy: number,
  vx: number,
) {
  if (!isHorizontalSwipe(dx, dy)) return index;
  const flick = Math.abs(dx) >= 22 && Math.abs(vx) >= 0.45 && dx * vx > 0;
  if (Math.abs(dx) < 48 && !flick) return index;
  return Math.max(0, Math.min(count - 1, index - Math.sign(dx)));
}
