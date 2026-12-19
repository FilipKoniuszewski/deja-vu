import type { Scores } from "../checkin/morning";
import type { Feedback } from "../checkin/workout";
import { workoutDistance, workoutDuration } from "./formatWorkout";
import type { Session } from "./workouts";

// Sentences for an earlier day, built on the phone from recorded values only.
// *Asterisks* mark the figures to emphasize. Notes never pass through here.

type Workout = Pick<Session, "activity" | "seconds" | "meters">;

function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return minutes < 1 ? workoutDuration(seconds) : workoutDuration(minutes * 60);
}

/** `null` means workouts could not be read. An empty list never implies rest. */
export function dayTitle(workouts: readonly Workout[] | null) {
  if (!workouts) return "Workouts unavailable";
  if (!workouts.length) return "No recorded workouts";
  const [first] = workouts;
  return workouts.length === 1
    ? first.activity + ", " + duration(first.seconds)
    : workouts.length + " workouts";
}

export function morningText({ energy, rested }: Scores) {
  return `You rated your energy *${energy} of 5* and feeling rested *${rested} of 5*.`;
}

const verbs: Record<string, string> = {
  Running: "ran",
  Cycling: "cycled",
  Swimming: "swam",
  Walking: "walked",
  Hiking: "hiked",
  Rowing: "rowed",
};
const satisfaction = {
  Satisfied: "you were satisfied with it",
  Neutral: "you were neutral about it",
  Disappointed: "you were disappointed with it",
};

export function workoutText(workout: Workout) {
  const time = `*${duration(workout.seconds)}*`;
  const distance = workout.meters ? `*${workoutDistance(workout.meters)}*` : "";
  const verb = verbs[workout.activity];
  if (verb)
    return distance
      ? `You ${verb} ${distance} in ${time}.`
      : `You ${verb} for ${time}.`;
  const activity =
    workout.activity === "Other workout"
      ? `You recorded a workout of ${time}`
      : `You recorded ${time} of ${workout.activity.toLowerCase()}`;
  return activity + (distance ? `, ${distance}.` : ".");
}

/** Empty while a rating is missing, because the story asks for it instead. */
export function feedbackText(feedback: Feedback | null | undefined) {
  if (!feedback) return "";
  if (feedback.status === "skipped") return "You skipped rating it.";
  return "version" in feedback
    ? `It felt ${feedback.difficulty.toLowerCase()} and ${satisfaction[feedback.satisfaction]}.`
    : `It felt ${feedback.feeling.toLowerCase()}.`;
}

export function nextMorningText({
  hrv,
  partial,
  hrvBefore,
  rested,
  restedBefore,
  late,
}: {
  hrv: number | null;
  /** An incomplete night keeps its value but is never compared. */
  partial: boolean;
  hrvBefore: number | null;
  rested: number | null;
  restedBefore: number | null;
  /** That day's check-in was saved after noon, so it cannot describe the morning. */
  late: boolean;
}) {
  const difference =
    hrv === null || hrvBefore === null || partial ? null : hrv - hrvBefore;
  const variability =
    hrv === null
      ? ""
      : partial
        ? `Your HRV was *${hrv} ms* from an incomplete night.`
        : difference === null
          ? `Your HRV was *${hrv} ms*.`
          : difference === 0
            ? `Your HRV was *${hrv} ms*, the same as the day before.`
            : `Your HRV was *${hrv} ms*, ${Math.abs(difference)} ms ${difference > 0 ? "higher" : "lower"} than the day before.`;
  const feeling =
    rested === null
      ? late
        ? "The check-in was saved after noon."
        : ""
      : restedBefore === null
        ? `You rated feeling rested *${rested} of 5*.`
        : rested === restedBefore
          ? `Feeling rested stayed at *${rested} of 5*.`
          : `Feeling rested went from *${restedBefore}* to *${rested} of 5*.`;
  if (!variability && !feeling) return "No HRV reading or check-in.";
  return [variability || "No HRV reading.", feeling || "No check-in."].join(
    " ",
  );
}
