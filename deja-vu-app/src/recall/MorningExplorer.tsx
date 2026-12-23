import { useState, type ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { colors as c } from "../colors";
import { dailyCard } from "../dailyCard";
import { Chevron } from "../Chevron";
import { StoryStep, StoryText } from "../StoryStep";
import { workoutDuration } from "../health/formatWorkout";
import { shiftDay } from "../health/dayNavigation";
import type { Outcomes } from "./outcomes";
import {
  minimumPairedDays,
  minimumRatedSessions,
  minimumRatedDays,
} from "./trainingSummary";
import { Skeleton } from "../Skeleton";
import { sportGroups, type ExplorerDay as Morning } from "./explorerDays";
import { morningDate } from "./morningDifferences";

const palette = [c.easier, c.fitness, c.improved, c.accentText];
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const displayDate = (date: number) =>
  (new Date(date).getFullYear() === new Date().getFullYear()
    ? dateLabel
    : morningDate
  ).format(date);
const time = (minutes: number) => workoutDuration(minutes * 60);
const sign = (n: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n);
function Overview({ days }: { days: Morning[] }) {
  const sessions = days.flatMap((d) => d.workouts);
  const active = days.filter((d) => d.workouts.length);
  const rated = sessions.filter((w) => w.rating);
  const ratedDays = days.filter((d) => d.workouts.some((w) => w.rating));
  const groups = sportGroups(days).map((g, i) => ({ ...g, color: palette[i] }));
  if (!sessions.length)
    return <Text style={s.meta}>No workouts recorded on these dates.</Text>;
  return (
    <View style={s.card}>
      <Text style={dailyCard.kicker}>ON SIMILAR DAYS</Text>
      <View style={s.baseline}>
        <Text style={s.big}>{sessions.length}</Text>
        <Text style={s.heading}>
          {"workout" + (sessions.length === 1 ? "" : "s")} on {active.length} of{" "}
          {days.length} days
        </Text>
      </View>
      <View style={s.row}>
        {groups.map((g) => (
          <View
            key={g.name}
            style={{
              flex: g.count,
              height: 7,
              borderRadius: 4,
              backgroundColor: g.color,
            }}
          />
        ))}
      </View>
      <View style={s.legend}>
        {groups.map((g) => (
          <View key={g.name} style={s.row}>
            <View style={[s.dot, { backgroundColor: g.color }]} />
            <Text style={s.key}>
              {g.name} {g.count}
            </Text>
          </View>
        ))}
      </View>
      {rated.length >= minimumRatedSessions &&
        ratedDays.length >= minimumRatedDays && (
          <View style={s.rule}>
            <StoryText>
              {"*" +
                rated.filter((w) => w.rating === "Harder than expected")
                  .length +
                " of " +
                rated.length +
                "* rated workouts felt harder than expected."}
            </StoryText>
          </View>
        )}
    </View>
  );
}

function NextMorning({ days, report }: { days: Morning[]; report: Outcomes }) {
  const [open, setOpen] = useState(false);
  const energy = days.flatMap((d) =>
    d.energy != null && d.nextEnergy != null ? [d.nextEnergy - d.energy] : [],
  );
  const metrics = (
    [
      ["HRV", "ms", report.hrv],
      ["Resting HR", "bpm", report.resting],
    ] as const
  ).filter(([, , m]) => m.count >= minimumPairedDays);
  if (!metrics.length && energy.length < minimumPairedDays) return null;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={s.toggle}
      >
        <Text style={s.strong}>The next morning</Text>
        <Chevron expanded={open} />
      </Pressable>
      {open && (
        <View style={s.stats}>
          <Text style={s.meta}>Compared with each matched morning</Text>
          {energy.length >= minimumPairedDays && (
            <Text style={s.body}>
              Energy was higher on {energy.filter((x) => x > 0).length} of{" "}
              {energy.length} mornings with both check-ins.
            </Text>
          )}
          {metrics.map(([name, unit, m]) => (
            <View key={name} style={s.row}>
              <Text style={[s.body, s.grow]}>{name}</Text>
              <Text style={s.meta}>{m.count} pairs</Text>
              <Text style={s.value}>
                {sign(Number(m.mean!.toFixed(1)))} {unit}
              </Text>
            </View>
          ))}
          {!!metrics.length && (
            <Text style={s.meta}>
              Average changes use only dates with both readings. Open a day
              below to see its readings.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

type Reference = { date: number; minutes: number; hrv: number };
type Details = (date: number) => ReactNode;
function Detail({
  day: d,
  reference,
  today,
  details,
}: {
  day: Morning;
  reference: Reference;
  today: boolean;
  details?: Details;
}) {
  const [more, setMore] = useState(false);
  const after =
    d.nextEnergy != null || d.nextHrv != null || d.nextResting != null;
  return (
    <View style={s.detail}>
      <StoryStep
        label="Morning"
        color={c.easier}
        last={!d.workouts.length && !after}
      >
        <Text style={s.meta}>
          vs {today ? "today" : morningDate.format(reference.date)} · Sleep{" "}
          {sign(d.sleep - reference.minutes)} min ·{" "}
          {"HRV\u00a0" + sign(d.hrv - reference.hrv) + "\u00a0ms"}
        </Text>
        {d.energy != null && <Text style={s.body}>Energy {d.energy}/5</Text>}
        {d.note && <Text style={s.body}>“{d.note}”</Text>}
      </StoryStep>
      {d.workouts.map((w, i) => (
        <StoryStep
          key={i}
          label={w.sport}
          detail={workoutDuration(w.seconds)}
          color={c.accentText}
          last={!after && i === d.workouts.length - 1}
        >
          {(w.intensity || w.rating) && (
            <Text style={s.body}>
              {[w.intensity, w.rating, w.satisfaction]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          )}
          {w.note && <Text style={s.body}>“{w.note}”</Text>}
        </StoryStep>
      ))}
      {after && (
        <StoryStep
          label="Next morning"
          color={c.fitness}
          detail={displayDate(shiftDay(d.date, 1))}
          last
        >
          {d.nextEnergy != null && (
            <Text style={s.body}>Energy {d.nextEnergy}/5</Text>
          )}
          {d.nextHrv != null && (
            <Text style={s.body}>
              HRV {d.hrv} → {d.nextHrv} ms
            </Text>
          )}
          {d.nextResting != null && d.resting != null && (
            <Text style={s.body}>
              Resting HR {d.resting} → {d.nextResting} bpm
            </Text>
          )}
        </StoryStep>
      )}

      {details && d.workouts.length > 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: more }}
            style={s.toggle}
            onPress={() => setMore(!more)}
          >
            <Text style={s.link}>Workout details</Text>
            <Chevron expanded={more} />
          </Pressable>
          {more && details(d.date)}
        </>
      )}
    </View>
  );
}

export function MorningExplorer({
  days,
  reference,
  today,
  report,
  failed,
  loading,
  available,
  retry,
  close,
  details,
  workoutsReady = true,
  notice,
}: {
  days: Morning[];
  reference: Reference;
  today: boolean;
  report: Outcomes;
  failed: boolean;
  loading: boolean;
  available: number;
  retry: () => void;
  close: () => void;
  details?: Details;
  workoutsReady?: boolean;
  notice?: ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  const [selection, select] = useState<number | null>();
  const selected =
    selection === undefined && days.length === 1 ? days[0].date : selection;
  const showWorkouts =
    workoutsReady && (days.length === 1 || days.some((d) => d.workouts.length));
  const empty = days.length
    ? null
    : available
      ? "No close matches"
      : "No comparable mornings";
  return (
    <View style={s.screen}>
      <View style={s.toggle}>
        <Text style={dailyCard.kicker}>DÉJÀ VU</Text>
        <Pressable accessibilityRole="button" onPress={close} style={s.done}>
          <Text style={s.strong}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.header}>
          <Text accessibilityRole="header" style={s.title}>
            Similar mornings
          </Text>
          <Text style={s.meta}>
            {today ? "Today" : morningDate.format(reference.date)} · Sleep{" "}
            {time(reference.minutes)} · HRV {reference.hrv} ms
          </Text>
        </View>
        {loading ? (
          <Skeleton loading variant="search" label="Finding similar mornings">
            {null}
          </Skeleton>
        ) : failed ? (
          <Pressable accessibilityRole="button" style={s.card} onPress={retry}>
            <Text style={s.heading}>Couldn’t load your history</Text>
            <Text style={s.link}>Try again</Text>
          </Pressable>
        ) : empty ? (
          <View style={s.card}>
            <Text style={s.heading}>{empty}</Text>
            <Text style={s.body}>
              {empty === "No close matches"
                ? "We found past mornings with sleep and HRV readings, but none were close enough to this morning."
                : "Earlier mornings need both sleep and HRV readings. You can compare them without writing a note."}
            </Text>
          </View>
        ) : (
          <>
            {notice}
            {days.length > 1 && (
              <>
                {workoutsReady && <Overview days={days} />}
                <NextMorning days={days} report={report} />
              </>
            )}
            <View>
              <View style={s.subhead}>
                <Text style={s.heading}>
                  {days.length === 1
                    ? "One similar morning"
                    : days.length + " similar mornings"}
                </Text>
                {days.length > 1 && <Text style={s.meta}>Recent first</Text>}
              </View>
              {days.map((d) => {
                const open = selected === d.date;
                return (
                  <View key={d.date} style={s.item}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      onPress={() => select(open ? null : d.date)}
                      style={({ pressed }) => [
                        s.entry,
                        pressed && { opacity: 0.65 },
                      ]}
                    >
                      <View style={[s.row, { alignItems: "flex-start" }]}>
                        <View style={[s.dateRow, s.grow]}>
                          <Text style={s.strong}>{displayDate(d.date)}</Text>
                          <Text style={s.meta}>
                            {time(d.sleep)} · {d.hrv} ms
                          </Text>
                        </View>
                        <View
                          style={{
                            height: 22 * fontScale,
                            justifyContent: "center",
                          }}
                        >
                          <Chevron expanded={open} />
                        </View>
                      </View>
                      {showWorkouts && (
                        <Text style={s.body}>
                          {d.workouts
                            .map(
                              (w) =>
                                w.sport +
                                " " +
                                workoutDuration(
                                  w.seconds < 60
                                    ? w.seconds
                                    : Math.round(w.seconds / 60) * 60,
                                ),
                            )
                            .join("  ·  ") || "No workout recorded"}
                        </Text>
                      )}
                      {!open && d.note && (
                        <Text numberOfLines={1} style={s.link}>
                          “{d.note}”
                        </Text>
                      )}
                    </Pressable>
                    {open && (
                      <Detail
                        day={d}
                        reference={reference}
                        today={today}
                        details={details}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
    backgroundColor: c.background,
  },
  content: { gap: 14, paddingBottom: 40 },
  header: { gap: 5 },
  title: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    color: c.text,
    flexShrink: 1,
  },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: c.text },
  body: { fontSize: 15, lineHeight: 21, color: c.text },
  meta: {
    fontSize: 14,
    lineHeight: 20,
    color: c.muted,
    fontVariant: ["tabular-nums"],
  },
  key: { flexShrink: 1, fontSize: 13, lineHeight: 18, color: c.text },
  link: { fontSize: 14, lineHeight: 20, color: c.easier },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  grow: { flex: 1 },
  toggle: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  done: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  card: { backgroundColor: c.panel, borderRadius: 18, padding: 17, gap: 12 },
  baseline: { flexDirection: "row", alignItems: "baseline", gap: 10 },
  big: { fontSize: 36, fontWeight: "700", letterSpacing: -1, color: c.text },
  legend: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  dot: { height: 8, width: 8, borderRadius: 4 },
  rule: { borderTopColor: c.tileEdge, borderTopWidth: 1, paddingTop: 12 },
  stats: { gap: 12, padding: 14, backgroundColor: c.panel, borderRadius: 14 },
  value: {
    color: c.text,
    fontSize: 15,
    textAlign: "right",
    minWidth: 80,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  subhead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingBottom: 12,
  },
  item: { borderTopColor: c.tileEdge, borderTopWidth: 1 },
  entry: { gap: 5, paddingVertical: 14 },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 5,
    flexWrap: "wrap",
  },
  detail: {
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
});
