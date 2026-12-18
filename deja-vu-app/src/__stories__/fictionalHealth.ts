// A deterministic fictional athlete for Storybook pages. The HealthKit and
// SecureStore mocks read from here, so every screen runs the app's own
// calculations on one consistent history. No personal records.
import { WorkoutActivityType } from "@kingstinct/react-native-healthkit/types";

const dayMs = 86_400_000;
const source = {
  name: "Fictional Watch",
  bundleIdentifier: "com.apple.health.fictional",
};
const sourceRevision = { source };
// Enough for a year of matching, its load baseline and the 1Y trend.
const historyLength = 460;

export const ids = {
  sleep: "HKCategoryTypeIdentifierSleepAnalysis",
  hrv: "HKQuantityTypeIdentifierHeartRateVariabilitySDNN",
  resting: "HKQuantityTypeIdentifierRestingHeartRate",
  heartRate: "HKQuantityTypeIdentifierHeartRate",
  vo2Max: "HKQuantityTypeIdentifierVO2Max",
  power: "HKQuantityTypeIdentifierCyclingPower",
};

/** Calendar day index, stable across daylight saving changes. */
function index(time: number) {
  const d = new Date(time);
  return Math.round(
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / dayMs,
  );
}
function midnight(k: number) {
  const d = new Date(k * dayMs);
  return new Date(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
  ).getTime();
}
/** Local time on day `k`. Negative hours fall on the previous evening. */
function at(k: number, hours: number) {
  const d = new Date(midnight(k));
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    0,
    Math.round(hours * 60),
  ).getTime();
}
function noise(k: number, salt: number) {
  const x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

type Plan = {
  sport: WorkoutActivityType;
  hour: number;
  minutes: number;
  meters?: number;
  /** 0 to 1, shapes heart rate and the next morning. */
  effort: number;
};

function plans(k: number): Plan[] {
  const r = noise(k, 1);
  const stretch = 0.85 + noise(k, 9) * 0.3;
  const { cycling, running, swimming, traditionalStrengthTraining } =
    WorkoutActivityType;
  switch (((k % 7) + 7) % 7) {
    case 1:
      return r < 0.15
        ? []
        : [
            {
              sport: cycling,
              hour: 17.5,
              minutes: 75 * stretch,
              meters: 36000 * stretch,
              effort: 0.5,
            },
          ];
    case 2:
      return [
        {
          sport: running,
          hour: 6.9,
          minutes: 40 * stretch,
          meters: 7600 * stretch,
          effort: 0.35,
        },
      ];
    case 3:
      return r < 0.5
        ? []
        : [
            {
              sport: swimming,
              hour: 12.5,
              minutes: 45,
              meters: 2000,
              effort: 0.45,
            },
          ];
    case 4:
      return [
        { sport: cycling, hour: 18, minutes: 62, meters: 31000, effort: 0.9 },
      ];
    case 5:
      return r < 0.2
        ? []
        : [
            {
              sport: running,
              hour: 18,
              minutes: 55 * stretch,
              meters: 11000 * stretch,
              effort: 0.65,
            },
          ];
    case 6:
      return [
        {
          sport: cycling,
          hour: 9,
          minutes: 150 * stretch,
          meters: 72000 * stretch,
          effort: 0.55,
        },
        ...(r < 0.4
          ? [
              {
                sport: traditionalStrengthTraining,
                hour: 17,
                minutes: 35,
                effort: 0.4,
              },
            ]
          : []),
      ];
    default:
      return [];
  }
}

function load(k: number) {
  return plans(k).reduce((sum, p) => sum + p.minutes * p.effort, 0);
}

/** The night that ends on the morning of day `k`. */
function night(k: number) {
  const previous = load(k - 1);
  const bed = -1.25 + noise(k, 3) * 1.1;
  const minutes = Math.round(400 + noise(k, 4) * 80 - previous * 0.2);
  return {
    bed: at(k, bed),
    wake: at(k, bed + minutes / 60),
    sleepless: noise(k, 2) < 0.03,
    hrv: Math.round(
      61 + 5 * Math.sin(k / 45) + (noise(k, 5) - 0.5) * 12 - previous * 0.08,
    ),
    hrvMissing: noise(k, 7) < 0.04,
    resting: Math.round(
      50 - 2 * Math.sin(k / 45) + noise(k, 6) * 3 + previous * 0.03,
    ),
  };
}

function now() {
  return Date.now();
}
function days(start: number, end: number) {
  const today = index(now());
  const from = Math.max(index(start) - 1, today - historyLength);
  const to = Math.min(index(end) + 1, today);
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
}
function inRange(start: number, end: number, from: number, to: number) {
  return start < to && end > from && start <= now();
}
function quantity(identifier: string, time: number, value: number) {
  return {
    uuid: identifier + "-" + time,
    startDate: new Date(time),
    endDate: new Date(time),
    quantity: value,
    sourceRevision,
  };
}

export function sleepSamples(from: number, to: number) {
  return days(from, to).flatMap((k) => {
    const n = night(k);
    if (n.sleepless) return [];
    const minute = 60_000;
    const parts: [number, number, number][] = [
      [3, n.bed, n.bed + 150 * minute],
      [2, n.bed + 150 * minute, n.bed + 158 * minute],
      [5, n.bed + 158 * minute, n.bed + 240 * minute],
      [3, n.bed + 240 * minute, n.wake],
    ];
    return parts
      .filter(([, start, end]) => inRange(start, end, from, to))
      .map(([value, start, end]) => ({
        uuid: "sleep-" + start,
        startDate: new Date(start),
        endDate: new Date(Math.min(end, now())),
        value,
        sourceRevision,
      }));
  });
}

function heartAt(k: number, time: number, base: number) {
  return Math.round(base + (noise(time / 60_000, k) - 0.5) * 6);
}

export function quantitySamples(identifier: string, from: number, to: number) {
  const out: ReturnType<typeof quantity>[] = [];
  for (const k of days(from, to)) {
    const n = night(k);
    const push = (time: number, value: number) => {
      if (time >= from && time <= to && time <= now())
        out.push(quantity(identifier, time, value));
    };
    if (identifier === ids.hrv && !n.sleepless && !n.hrvMissing)
      [1, 3.5, 6].forEach((h, i) =>
        push(n.bed + h * 3_600_000, n.hrv + (i - 1) * 2.4),
      );
    if (identifier === ids.resting) push(at(k, 7.5), n.resting);
    if (identifier === ids.heartRate && !n.sleepless)
      for (let t = n.bed; t < n.wake; t += 5 * 60_000)
        push(t, heartAt(k, t, n.resting + 3));
    if (identifier === ids.vo2Max && k % 4 === 0)
      push(at(k, 9), 46 + 1.5 * Math.sin(k / 60) + noise(k, 8) * 0.6);
  }
  return out;
}

export type FictionalWorkout = ReturnType<typeof workout>;

function workout(k: number, plan: Plan, n: number) {
  const start = at(k, plan.hour);
  const seconds = Math.round(plan.minutes * 60);
  const end = start + seconds * 1000;
  const uuid = `fictional-${k}-${n}`;
  const swim = plan.sport === WorkoutActivityType.swimming;
  let heart: ReturnType<typeof quantity>[] | undefined;
  const series = () =>
    (heart ??= Array.from(
      { length: Math.floor(seconds / (swim ? 60 : 10)) },
      (_, i) => {
        const t = start + i * (swim ? 60_000 : 10_000);
        const progress = i / (seconds / (swim ? 60 : 10));
        const warm = Math.min(1, progress * 8);
        const interval =
          plan.effort > 0.8 && progress > 0.15 && progress < 0.85
            ? Math.floor((t - start) / 210_000) % 2
              ? -12
              : 14
            : 0;
        const rate = 105 + warm * plan.effort * 62 + interval;
        return quantity(ids.heartRate, t, heartAt(k, t, rate));
      },
    ));
  return {
    uuid,
    workoutActivityType: plan.sport,
    startDate: new Date(start),
    endDate: new Date(end),
    duration: { quantity: seconds, unit: "s" },
    totalDistance:
      plan.meters === undefined
        ? undefined
        : { quantity: Math.round(plan.meters), unit: "m" },
    sourceRevision,
    events: [],
    heartSamples: series,
    async getStatistic(identifier: string) {
      if (identifier === ids.power)
        return plan.sport === WorkoutActivityType.cycling
          ? {
              averageQuantity: {
                quantity: Math.round(150 + plan.effort * 110),
              },
            }
          : undefined;
      const values = series().map((s) => s.quantity);
      return {
        averageQuantity: {
          quantity: values.reduce((a, b) => a + b, 0) / values.length,
        },
        maximumQuantity: { quantity: Math.max(...values) },
      };
    },
  };
}

const workoutCache = new Map<number, FictionalWorkout[]>();
export function workouts(from: number, to: number) {
  return days(from, to).flatMap((k) => {
    let list = workoutCache.get(k);
    if (!list) {
      list = plans(k).map((plan, n) => workout(k, plan, n));
      workoutCache.set(k, list);
    }
    return list.filter(
      (w) => +w.startDate >= from && +w.startDate <= to && +w.endDate <= now(),
    );
  });
}

// SecureStore contents for the fictional athlete: check-ins, zones and the
// startup flag. Today's morning check-in is left open.
const notes = [
  "Legs heavy after yesterday's intervals.",
  "Slept through, woke before the alarm.",
  "Busy week at work, short on sleep.",
  "Felt fresh on the stairs.",
];
const workoutNotes = [
  "Windy on the way back.",
  "Strong on the climbs.",
  "Started too fast, faded at the end.",
];
function localDay(time: number) {
  const d = new Date(time);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const clamp = (n: number) => Math.min(5, Math.max(1, Math.round(n)));

export function fictionalStore({ checkIns = true, startup = true } = {}) {
  const entries = new Map<string, string>([
    ...(startup ? [["dejavu.daily.startup.v1", "1"] as const] : []),
    ["dejavu.zones.v1." + WorkoutActivityType.cycling, "[130,145,160,172]"],
    ["dejavu.zones.v1." + WorkoutActivityType.running, "[135,150,163,175]"],
    ["dejavu.zones.v1." + WorkoutActivityType.swimming, "[120,135,148,160]"],
  ]);
  if (!checkIns) return entries;
  const today = index(now());
  for (let k = today - 150; k < today; k++) {
    const n = night(k);
    const stamp = new Date(at(k, 7.2)).toISOString();
    if (noise(k, 11) < 0.75) {
      const rested = clamp(3 + (n.hrv - 61) / 6 + (noise(k, 12) - 0.5) * 2);
      entries.set(
        "dejavu.morning.v1." + localDay(midnight(k)),
        JSON.stringify({
          status: "saved",
          scores: {
            energy: clamp(rested + (noise(k, 13) - 0.5) * 2),
            soreness: clamp(1 + load(k - 1) / 30),
            motivation: clamp(3 + (noise(k, 14) - 0.3) * 3),
            rested,
          },
          note: noise(k, 15) < 0.12 ? notes[k % notes.length] : "",
          recordedAt: stamp,
          updatedAt: stamp,
        }),
      );
    }
    plans(k).forEach((plan, i) => {
      if (noise(k, 16 + i) > 0.65) return;
      const time = new Date(at(k, plan.hour + plan.minutes / 60 + 0.3));
      const hard = plan.effort > 0.8;
      entries.set(
        "dejavu.workout.v1." + `fictional-${k}-${i}`,
        JSON.stringify({
          version: 2,
          status: "saved",
          satisfaction:
            noise(k, 17) < 0.15
              ? "Disappointed"
              : noise(k, 18) < 0.35
                ? "Neutral"
                : "Satisfied",
          difficulty:
            hard && noise(k, 19) < 0.6
              ? "Harder than expected"
              : noise(k, 20) < 0.2
                ? "Easier than expected"
                : "As expected",
          note: noise(k, 21) < 0.1 ? workoutNotes[k % workoutNotes.length] : "",
          recordedAt: time.toISOString(),
          updatedAt: time.toISOString(),
        }),
      );
    });
  }
  return entries;
}

/** In-memory SecureStore shared by the mock and page stories. */
export const secureValues = new Map<string, string>();
export function resetStore(options?: Parameters<typeof fictionalStore>[0]) {
  secureValues.clear();
  for (const [key, value] of fictionalStore(options))
    secureValues.set(key, value);
}
