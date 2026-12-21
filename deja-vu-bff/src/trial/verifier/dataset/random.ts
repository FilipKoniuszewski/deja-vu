export type Random = ReturnType<typeof random>;

// FNV-1a. Each split and group gets its own stream, so changing one group
// leaves the others byte for byte the same.
export function seedOf(text: string) {
  let hash = 0x811c9dc5;
  for (const char of text)
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  return hash >>> 0;
}

// Mulberry32. Math.random cannot be seeded.
export function random(seed: number) {
  let state = seed >>> 0;
  const decks = new Map<unknown, unknown[]>();
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)]!;
  const chance = (p: number) => next() < p;
  function shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = int(0, i);
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    return copy;
  }
  // Use every item once before repeating any, so no phrasing dominates.
  function deal<T>(items: readonly T[]): T {
    let deck = decks.get(items) as T[] | undefined;
    if (!deck?.length) decks.set(items, (deck = shuffle(items)));
    return deck.pop()!;
  }
  return { next, int, pick, chance, shuffle, deal };
}
