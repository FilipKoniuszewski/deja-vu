// The oldest day is the first page. iOS can overscroll at either edge.
export function pageAtOffset(offset: number, width: number, count: number) {
  if (width <= 0 || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(offset / width)));
}

// A shorter tab must still reach the visible bottom edge. Ignore elastic overscroll.
export function visibleBottom(
  offsetY: number,
  viewportHeight: number,
  contentHeight: number,
) {
  return Math.max(
    0,
    Math.ceil(Math.min(contentHeight, offsetY + viewportHeight)),
  );
}

export function shiftDay(date: number, offset: number) {
  const d = new Date(date);
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + offset,
  ).getTime();
}

export function monthStart(date: number, offset = 0) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
}

export function calendarDays(month: number) {
  const first = monthStart(month);
  const monday = shiftDay(first, -((new Date(first).getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => shiftDay(monday, i));
}

export function workoutIndicator(count: number | undefined) {
  if (count === undefined)
    return { dots: 0, label: "Workout data unavailable" };
  if (count === 0) return { dots: 0, label: "No recorded workouts" };
  return {
    dots: Math.min(count, 3),
    label: count === 1 ? "1 recorded workout" : count + " recorded workouts",
  };
}
