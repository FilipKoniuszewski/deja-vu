// The oldest day is the first page. iOS can overscroll at either edge.
export function pageAtOffset(offset: number, width: number, count: number) {
  if (width <= 0 || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(offset / width)));
}
