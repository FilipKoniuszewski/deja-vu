import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  checkInTime,
  RatingGrid,
  type MorningCheckInState,
} from "../checkin/MorningCheckIn";
import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import {
  feedbackRevision,
  morningRevision,
  readFeedback,
  readMorning,
  subscribeFeedback,
  subscribeMorning,
} from "../checkin/store";
import type { Feedback } from "../checkin/workout";
import { WorkoutCheckIn } from "../checkin/WorkoutCheckIn";
import { colors as c } from "../colors";
import { dailyCard } from "../dailyCard";
import { useReportMotion } from "../recall/ReportControls";
import { ReportTools, type ReportTool } from "../recall/ReportTools";
import { Skeleton } from "../Skeleton";
import { StoryStep } from "../StoryStep";
import { shiftDay } from "./dayNavigation";
import {
  dayTitle,
  feedbackText,
  morningText,
  nextMorningText,
  workoutText,
} from "./dayText";
import { clock } from "./formatWorkout";
import type { TrendDay } from "./trends";
import type { Session } from "./workouts";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

type NextNight = Pick<TrendDay, "date" | "hrv" | "partial">;

// The next morning's overnight HRV and check-in. `known` is undefined when the
// loaded history ends before that night, and null when it has no reading.
function useNextMorning(date: number, known: NextNight | null | undefined) {
  const next = shiftDay(date, 1);
  const [night, setNight] = useState(known);
  const [entry, setEntry] = useState<Entry | null>();
  const revision = useSyncExternalStore(subscribeMorning, morningRevision);
  useEffect(() => {
    setNight(known);
    if (known !== undefined) return;
    let active = true;
    import("./readHealth")
      .then(({ readTrendHistory }) => readTrendHistory(shiftDay(next, 1), 1))
      .then((rows) => {
        if (active) setNight(rows.find((row) => row.date === next) ?? null);
      })
      .catch(() => {
        if (active) setNight(null);
      });
    return () => {
      active = false;
    };
  }, [known, next]);
  useEffect(() => {
    let active = true;
    readMorning(localDay(new Date(next)))
      .then((value) => {
        if (active) setEntry(value);
      })
      .catch(() => {
        if (active) setEntry(null);
      });
    return () => {
      active = false;
    };
  }, [next, revision]);
  return { next, night, entry };
}

type Rating = Feedback | null | "unread";

// Ratings for the day's sentences. They update after a check-in is saved.
function useFeedback(sessions: readonly Session[] | null) {
  const revision = useSyncExternalStore(subscribeFeedback, feedbackRevision);
  const [ratings, setRatings] = useState<Map<string, Rating>>();
  useEffect(() => {
    if (!sessions?.length) return;
    let active = true;
    Promise.all(
      sessions.map(
        async ({ id }): Promise<[string, Rating]> => [
          id,
          await readFeedback(id).catch(() => "unread" as const),
        ],
      ),
    ).then((rows) => {
      if (active) setRatings(new Map(rows));
    });
    return () => {
      active = false;
    };
  }, [sessions, revision]);
  return ratings;
}

// Figures between asterisks are bold and stay on one line.
function Prose({ children }: { children: string }) {
  return (
    <Text style={s.prose}>
      {children.split(/\*(.+?)\*/g).map((part, i) =>
        i % 2 ? (
          <Text key={i} style={{ fontWeight: "700" }}>
            {part.replace(/ /g, "\u00A0")}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function Morning({ checkIn }: { checkIn: MorningCheckInState }) {
  const { entry, error, busy, retry } = checkIn;
  if (error)
    return (
      <Pressable accessibilityRole="button" onPress={retry}>
        <Text style={s.small}>{error} Tap to retry.</Text>
      </Pressable>
    );
  if (busy && !entry) return <Loading label="Loading morning check-in" />;
  if (entry?.status !== "saved")
    return (
      <Prose>
        {entry ? "You skipped the check-in." : "No check-in was saved."}
      </Prose>
    );
  return (
    <>
      <Prose>{morningText(entry.scores)}</Prose>
      {!!entry.note && (
        <Text style={[s.note, { color: c.easier }]}>“{entry.note}”</Text>
      )}
    </>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <View style={{ minHeight: 24, justifyContent: "center" }}>
      <Skeleton loading variant="line" label={label}>
        {null}
      </Skeleton>
    </View>
  );
}

function Training({
  sessions,
  ratings,
  asking,
}: {
  sessions: readonly Session[] | null;
  ratings: Map<string, Rating> | undefined;
  /** Unrated workouts ask here unless their details are open below. */
  asking: boolean;
}) {
  if (!sessions) return <Prose>Workouts couldn’t be read.</Prose>;
  if (!sessions.length) return <Prose>No workouts were recorded.</Prose>;
  return (
    <View style={{ gap: 14 }}>
      {sessions.map((session) => {
        const rating = ratings?.get(session.id);
        const feedback = rating === "unread" ? undefined : rating;
        const note = feedback?.status === "saved" ? feedback.note : "";
        return (
          <View key={session.id} style={{ gap: 6 }}>
            <Prose>
              {[workoutText(session), feedbackText(feedback)]
                .filter(Boolean)
                .join(" ")}
            </Prose>
            {!!note && (
              <Text style={[s.note, { color: c.accentText }]}>“{note}”</Text>
            )}
            {asking && (rating === null || rating === "unread") && (
              <WorkoutCheckIn session={session} plain />
            )}
          </View>
        );
      })}
    </View>
  );
}

function NextMorning({
  day,
  checkIn,
  known,
}: {
  day: { date: number; hrv: number | null; partial: boolean };
  checkIn: Entry | null;
  known: NextNight | null | undefined;
}) {
  const { next, night, entry } = useNextMorning(day.date, known);
  // Only a check-in saved that morning describes how the morning felt.
  const saved = entry ?? null;
  const rested = eligibleMorning(saved, next, shiftDay(next, 1))
    ? saved.scores.rested
    : null;
  return (
    <StoryStep
      label="Next morning"
      detail={shortDate.format(next)}
      color={c.fitness}
      last
    >
      {night === undefined || entry === undefined ? (
        <Loading label="Loading the next morning" />
      ) : (
        <Prose>
          {nextMorningText({
            hrv: night?.hrv ?? null,
            partial: !!night?.partial,
            hrvBefore: day.partial ? null : day.hrv,
            rested,
            restedBefore: eligibleMorning(
              checkIn,
              day.date,
              shiftDay(day.date, 1),
            )
              ? checkIn.scores.rested
              : null,
            late: entry?.status === "saved" && rested === null,
          })}
        </Prose>
      )}
    </StoryStep>
  );
}

/** An earlier day written like today's report: sentences first, details on demand. */
export function DayStory({
  day,
  checkIn,
  next,
  details,
  action,
}: {
  day: {
    date: number;
    hrv: number | null;
    partial: boolean;
    workouts: Session[] | null;
  };
  checkIn: MorningCheckInState;
  /** The following night from loaded history; undefined when not loaded. */
  next: NextNight | null | undefined;
  /** Workout cards with zones and feedback. */
  details: ReactNode;
  /** Search for similar mornings, directly below the story. */
  action: ReactNode;
}) {
  const [open, setOpen] = useState<"workouts" | "ratings">();
  const animate = useReportMotion();
  const ratings = useFeedback(day.workouts);
  const { entry } = checkIn;
  const sessions = day.workouts ?? [];
  const today = new Date().setHours(0, 0, 0, 0);
  const showNext = shiftDay(day.date, 1) <= today;
  const tool = (
    id: "workouts" | "ratings",
    text: Pick<ReportTool, "icon" | "label" | "wide">,
  ): ReportTool => ({
    ...text,
    id,
    spoken: text.wide,
    expanded: open === id,
    onPress: () => {
      animate();
      setOpen(open === id ? undefined : id);
    },
  });
  const tools: ReportTool[] = [];
  if (sessions.length)
    tools.push(
      tool("workouts", {
        icon: require("../../assets/icons/heart.png"),
        label: sessions.length === 1 ? "Workout" : "Workouts",
        wide: "Workout details",
      }),
    );
  if (entry?.status === "saved")
    tools.push(
      tool("ratings", {
        icon: require("../../assets/icons/neutral.png"),
        label: "Ratings",
        wide: "Morning ratings",
      }),
    );
  return (
    <View style={[dailyCard.report, { borderTopColor: c.easier }]}>
      <View style={{ gap: 4 }}>
        <Text style={[dailyCard.kicker, { color: c.easier }]}>
          DÉJÀ VU · THIS DAY
        </Text>
        <Text accessibilityRole="header" style={dailyCard.title}>
          {dayTitle(day.workouts)}
        </Text>
      </View>
      <View>
        <StoryStep label="Morning" detail={checkInTime(entry)} color={c.easier}>
          <Morning checkIn={checkIn} />
        </StoryStep>
        <StoryStep
          label="Training"
          detail={
            sessions.length <= 3
              ? sessions.map(({ start }) => clock.format(start)).join(" · ")
              : undefined
          }
          color={c.accentText}
          last={!showNext}
        >
          <Training
            sessions={day.workouts}
            ratings={ratings}
            asking={open !== "workouts"}
          />
        </StoryStep>
        {showNext && <NextMorning day={day} checkIn={entry} known={next} />}
      </View>
      {action}
      {tools.length > 0 && <ReportTools tools={tools} />}
      {open === "workouts" && details}
      {open === "ratings" && entry?.status === "saved" && (
        <RatingGrid scores={entry.scores} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  prose: { color: c.text, fontSize: 16, lineHeight: 24 },
  note: { fontSize: 15, lineHeight: 21 },
  small: { color: c.muted, fontSize: 13, lineHeight: 18 },
});
