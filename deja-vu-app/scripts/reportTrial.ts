import { scenarioRequest, type Scenario } from "./reportScenarios";
import { shiftDay } from "../src/health/dayNavigation";
import { loadBefore } from "../src/health/recentLoad";
import { reportContext } from "../src/recall/reportContext";
import { fictionalProfile } from "./fictionalProfiles";

type Profile = Parameters<typeof fictionalProfile>[0];

const instructions = [
  "Write a morning report in English for an endurance athlete in at most 85 words.",
  "Start with sleep, energy and motivation. Convert sleep minutes to hours and minutes.",
  "Compare seven-day load with the preceding four weeks only if a percentage is supplied.",
  "Separate today from the matched days. Never infer why a morning matched.",
  "Give the match count, one training observation and one next-morning observation.",
  "Respect the limits, include counts and caveats, and use only explicit overlaps.",
  "Omit missing comparisons, technical labels and advice.",
].join(" ");

export function trialRequest(profile: Profile) {
  const input = fictionalProfile(profile);
  const date = input.reference.date;
  // These extra fictional workouts are outside the matched mornings.
  // They contribute to recent load only.
  const extra = profile === "established" ? [2, 8, 15, 22, 29] : [];
  const load = loadBefore(date, [
    ...(input.sessions ?? []),
    ...extra.map((days) => {
      const start = shiftDay(date, -days) + 10 * 3600000;
      return { start, end: start + 3600000, points: days === 2 ? 86 : 100 };
    }),
  ]);
  const { context } = reportContext({ ...input, week: load.week });
  return {
    instructions,
    input: JSON.stringify({
      context,
      ...(load.change !== null &&
        !load.estimatedChange && {
          sevenDayLoadVsPriorFourWeekAveragePercent: load.change,
        }),
    }),
  };
}

type Writer = (request: ReturnType<typeof trialRequest>) => Promise<string>;

// The caller supplies the writer. This experiment has no network client.
export async function writeTrial(profile: Profile | Scenario, write: Writer) {
  const request =
    profile === "new" || profile === "established"
      ? trialRequest(profile)
      : scenarioRequest(profile);
  return writeRequest(request, write);
}

export async function writeRequest(
  request: ReturnType<typeof trialRequest>,
  write: Writer,
) {
  const text = (await write(request)).trim();
  if (!text || text.split(/\s+/).length > 85)
    throw new Error("Expected a report of 1–85 words");
  return text;
}
