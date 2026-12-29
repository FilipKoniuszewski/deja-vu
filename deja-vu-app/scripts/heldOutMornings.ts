// Fictional athlete judgements fixed before scoring. Ratings run from 1 to 5
// in the order energy, rested, motivation, soreness. Higher soreness means more.
// All labels are days ago. Missing evidence is distinct from a contradictory report.
export type Reading = {
  ago: number;
  hrv: number | null;
  minutes: number | null;
  ratings?: [number, number, number, number];
  partial?: boolean;
};
export type MorningCase = {
  name: string;
  today: Reading;
  earlier: Reading[];
  accept: number[];
  conflict: number[];
};
export const heldOut: MorningCase[] = [
  {
    // I still wanted to ride after a short night despite low energy.
    name: "Tired but keen",
    today: { ago: 0, hrv: 51, minutes: 313, ratings: [2, 1, 5, 2] },
    earlier: [
      { ago: 2, hrv: 51, minutes: 313, ratings: [5, 5, 1, 4] },
      { ago: 9, hrv: 52, minutes: 312 },
      { ago: 18, hrv: 48, minutes: 332, ratings: [2, 2, 5, 2] },
      { ago: 41, hrv: 53, minutes: 307, ratings: [1, 1, 4, 2] },
    ],
    accept: [18, 41],
    conflict: [2],
  },
  {
    // Severe soreness is the defining difference even with good sleep.
    name: "Rested with sore legs",
    today: { ago: 0, hrv: 82, minutes: 469, ratings: [4, 5, 4, 5] },
    earlier: [
      { ago: 3, hrv: 82, minutes: 468, ratings: [4, 5, 4, 1] },
      { ago: 14, hrv: 78, minutes: 485, ratings: [4, 5, 4, 4] },
      { ago: 38, hrv: 81, minutes: 472, ratings: [4, 4, 4, 1] },
    ],
    accept: [14],
    conflict: [3, 38],
  },
  {
    // I lacked motivation for the early swim. Both earlier entries say I was eager.
    name: "Low motivation only",
    today: { ago: 0, hrv: 67, minutes: 432, ratings: [4, 4, 1, 1] },
    earlier: [
      { ago: 4, hrv: 67, minutes: 432, ratings: [4, 4, 5, 1] },
      { ago: 12, hrv: 66, minutes: 429, ratings: [4, 4, 5, 2] },
    ],
    accept: [],
    conflict: [4, 12],
  },
  {
    // I skipped today's check-in. Prior scores cannot fill it in.
    name: "Unknown today",
    today: { ago: 0, hrv: 88, minutes: 391 },
    earlier: [
      { ago: 8, hrv: 88, minutes: 391, ratings: [2, 2, 3, 4] },
      { ago: 17, hrv: 88, minutes: 391, ratings: [5, 5, 5, 1] },
    ],
    accept: [],
    conflict: [],
  },
  {
    // Only the watch has a history.
    name: "First check-in",
    today: { ago: 0, hrv: 43, minutes: 350, ratings: [1, 2, 1, 4] },
    earlier: [
      { ago: 1, hrv: 43, minutes: 350 },
      { ago: 15, hrv: 44, minutes: 353 },
    ],
    accept: [],
    conflict: [],
  },
  {
    // A documented feeling alone cannot establish matching sleep and HRV.
    name: "Incomplete nights",
    today: { ago: 0, hrv: 62, minutes: 410, ratings: [3, 3, 4, 4] },
    earlier: [
      { ago: 5, hrv: null, minutes: 411, ratings: [3, 3, 4, 4] },
      { ago: 10, hrv: 61, minutes: null, ratings: [3, 3, 4, 4] },
      { ago: 24, hrv: 62, minutes: 410, ratings: [3, 3, 4, 4], partial: true },
    ],
    accept: [],
    conflict: [],
  },
  {
    // I remember one rated morning among months of watch-only records.
    name: "One documented experience",
    today: { ago: 0, hrv: 71, minutes: 377, ratings: [2, 2, 4, 3] },
    earlier: [
      ...Array.from({ length: 24 }, (_, i) => ({
        ago: 7 * (i + 1),
        hrv: 70 + (i % 3),
        minutes: 374 + (i % 7),
      })),
      { ago: 183, hrv: 75, minutes: 402, ratings: [2, 2, 4, 3] },
    ],
    accept: [183],
    conflict: [],
  },
  {
    // Feeling good is a legitimate match even without a complaint.
    name: "Fresh and eager",
    today: { ago: 0, hrv: 97, minutes: 486, ratings: [5, 5, 5, 1] },
    earlier: [
      { ago: 7, hrv: 97, minutes: 486, ratings: [1, 1, 1, 5] },
      { ago: 16, hrv: 94, minutes: 471, ratings: [4, 5, 5, 1] },
      { ago: 31, hrv: 98, minutes: 493, ratings: [5, 5, 5, 1] },
    ],
    accept: [16, 31],
    conflict: [7],
  },
  {
    // Repeated ratings span very different sleep and HRV readings.
    name: "Same answers across a wide range",
    today: { ago: 0, hrv: 76, minutes: 443, ratings: [3, 3, 3, 3] },
    earlier: [
      { ago: 6, hrv: 41, minutes: 277, ratings: [3, 3, 3, 3] },
      { ago: 22, hrv: 110, minutes: 559, ratings: [3, 3, 3, 3] },
      { ago: 42, hrv: 74, minutes: 450, ratings: [3, 3, 3, 3] },
    ],
    accept: [42],
    conflict: [],
  },
  {
    // Low energy and poor sleep can coexist with very different motivation and soreness.
    name: "Two shared concerns can obscure two reversals",
    today: { ago: 0, hrv: 57, minutes: 348, ratings: [2, 2, 1, 5] },
    earlier: [
      { ago: 3, hrv: 57, minutes: 348, ratings: [2, 2, 5, 1] },
      { ago: 8, hrv: 56, minutes: 345 },
      { ago: 47, hrv: 54, minutes: 334, ratings: [1, 2, 1, 4] },
    ],
    accept: [47],
    conflict: [3],
  },
];
