import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import {
  CheckInStory,
  checkInTime,
  type MorningCheckInState,
} from "../checkin/MorningCheckIn";
import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import {
  morningRevision,
  readMorning,
  subscribeMorning,
} from "../checkin/store";
import { shiftDay } from "./dayNavigation";
import type { TrendDay } from "./trends";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const signed = (n: number) => (n > 0 ? "+" + n : n < 0 ? "−" + -n : "±0");

/** One step of a past day: a colored node on the rail, a label and its content. */
export function StoryStep({
  label,
  detail,
  color,
  last = false,
  children,
}: {
  label: string;
  detail?: string;
  color: string;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={s.step}>
      <View style={s.rail}>
        <View style={[s.node, { borderColor: color }]} />
        {!last && <View style={s.line} />}
      </View>
      <View style={[s.body, !last && { paddingBottom: 18 }]}>
        <View style={s.head}>
          <Text accessibilityRole="header" style={[s.label, { color }]}>
            {label}
          </Text>
          {!!detail && <Text style={s.detail}>{detail}</Text>}
        </View>
        {children}
      </View>
    </View>
  );
}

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
  const late = entry?.status === "saved" && rested === null;
  const before =
    eligibleMorning(checkIn, day.date, shiftDay(day.date, 1)) &&
    checkIn.scores.rested;
  const hrv = night?.hrv ?? null;
  const hrvChange =
    hrv !== null && !night?.partial && day.hrv !== null && !day.partial
      ? signed(hrv - day.hrv) + " ms"
      : null;
  return (
    <StoryStep
      label="NEXT MORNING"
      detail={shortDate.format(next)}
      color={c.easier}
      last
    >
      <View style={s.next}>
        <View
          accessible
          accessibilityLabel={
            "HRV the next morning, " +
            (hrv === null ? "no reading" : hrv + " milliseconds") +
            (hrvChange ? ", " + hrvChange + " compared with this morning" : "")
          }
        >
          <Text style={s.detail}>HRV{night?.partial ? " · partial" : ""}</Text>
          <Text style={s.value}>
            {night === undefined ? "…" : hrv === null ? "—" : hrv + " ms"}
            {!!hrvChange && <Text style={s.change}> {hrvChange}</Text>}
          </Text>
        </View>
        <View
          accessible
          accessibilityLabel={
            "Feeling rested the next morning, " +
            (rested === null ? "not recorded" : rested + " out of 5") +
            (rested !== null && before
              ? ", " + signed(rested - before) + " compared with this morning"
              : "")
          }
        >
          <Text style={s.detail}>Feeling rested</Text>
          <Text style={s.value}>
            {entry === undefined ? "…" : rested === null ? "—" : rested + "/5"}
            {rested !== null && !!before && (
              <Text style={s.change}> {signed(rested - before)}</Text>
            )}
          </Text>
        </View>
      </View>
      {late && (
        <Text style={s.detail}>That check-in was saved after noon.</Text>
      )}
    </StoryStep>
  );
}

/** A past day read as a story: the morning, the training and the next morning. */
export function DayStory({
  day,
  checkIn,
  training,
  workouts,
  next,
}: {
  day: { date: number; hrv: number | null; partial: boolean };
  checkIn: MorningCheckInState;
  /** Workout cards for the day. */
  training: ReactNode;
  workouts: number | undefined;
  /** The following night from loaded history; undefined when not loaded. */
  next: NextNight | null | undefined;
}) {
  const today = new Date().setHours(0, 0, 0, 0);
  const showNext = shiftDay(day.date, 1) <= today;
  return (
    <View style={{ marginTop: 4 }}>
      <StoryStep
        label="MORNING"
        detail={checkInTime(checkIn.entry)}
        color={c.easier}
      >
        <CheckInStory checkIn={checkIn} />
      </StoryStep>
      <StoryStep
        label="TRAINING"
        detail={
          workouts ? workouts + (workouts === 1 ? " workout" : " workouts") : ""
        }
        color={c.accentText}
        last={!showNext}
      >
        {training}
      </StoryStep>
      {showNext && (
        <NextMorning day={day} checkIn={checkIn.entry} known={next} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: "row", gap: 12 },
  rail: { width: 14, alignItems: "center" },
  node: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    marginTop: 3,
    backgroundColor: c.panel,
  },
  line: { flex: 1, width: 2, marginTop: 2, backgroundColor: c.tileEdge },
  body: { flex: 1, gap: 8 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  label: { fontSize: 11, letterSpacing: 1.2, fontWeight: "700" },
  detail: { color: c.muted, fontSize: 13, lineHeight: 18 },
  next: { flexDirection: "row", flexWrap: "wrap", columnGap: 28, rowGap: 8 },
  value: {
    color: c.text,
    fontSize: 18,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  change: { color: c.muted, fontSize: 13, fontWeight: "600" },
});
