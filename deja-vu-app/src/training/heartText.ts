import { basis, positive, type Measured, type Workout } from "./match";

export type Rated = Measured & { averageHR: number };

export function noun(w: Pick<Workout, "activity" | "cycling">) {
  return w.cycling
    ? "ride"
    : w.activity === "Running"
      ? "run"
      : w.activity === "Swimming"
        ? "swim"
        : "workout";
}

export const sameYear = (a: number, b: number) =>
  new Date(a).getFullYear() === new Date(b).getFullYear();

const month = new Intl.DateTimeFormat("en-GB", { month: "long" });
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
const fullDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Earlier workouts with a recorded average HR, oldest first. */
export function withHeart(matches: Measured[]) {
  return matches
    .filter((w): w is Rated => positive(w.averageHR))
    .sort((a, b) => a.start - b.start);
}

// Describes where this workout's average HR sits among the shown matches only,
// without reading anything into why. Figures to emphasise sit between *asterisks*.
export function heartText(current: Rated, earlier: Rated[], total: number) {
  const hr = current.averageHR;
  const values = earlier.map((w) => w.averageHR);
  const low = Math.min(...values),
    high = Math.max(...values);
  const method = basis(current);
  const at =
    "at similar " +
    (method === "pace" || method === "power" ? "average " : "") +
    method;
  const plural = noun(current) + "s";
  const range = `*${low === high ? low : low + "–" + high} bpm*`;
  const first = earlier[0].start;
  const recent = sameYear(first, current.start);
  const text =
    earlier.length === 1
      ? `*${values[0]} bpm* on ${(recent ? dayMonth : fullDate).format(first)}, *${hr} bpm* this time, ${at}.`
      : low === high && hr === low
        ? `Same average HR as all ${values.length} earlier ${plural}, *${hr} bpm*.`
        : hr < low
          ? `Lowest average HR of these ${values.length + 1} ${plural} ${at}, down from *${values[0]} bpm* in ${(recent ? month : monthYear).format(first)}.`
          : hr > high
            ? `Highest average HR of these ${values.length + 1} ${plural} ${at}. Earlier ${plural} ranged ${range}.`
            : `Within the range of earlier ${plural} ${at}, ${range}.`;
  return earlier.length < total
    ? `${text} Heart rate recorded for ${earlier.length} of ${total}.`
    : text;
}
