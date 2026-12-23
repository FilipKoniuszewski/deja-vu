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
import {
  shortActivity,
  unbroken,
  workoutDuration,
} from "../health/formatWorkout";
import { shiftDay } from "../health/dayNavigation";
import type { Outcomes } from "./outcomes";
import {
  minimumPairedDays,
  minimumRatedSessions,
  minimumRatedDays,
} from "./trainingSummary";
import { Skeleton } from "../Skeleton";
import {
  explorerMetrics,
  sportGroups,
  type ExplorerDay as Morning,
} from "./explorerDays";
import { morningDate } from "./morningDifferences";

const other = "Other sports";
const palette = [c.easier, c.fitness, c.improved, c.steel];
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
const time = (seconds: number) => unbroken(workoutDuration(seconds));
const rounded = (seconds: number) =>
  seconds < 60 ? seconds : Math.round(seconds / 60) * 60;
const sign = (n: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n);
const plural = (n: number, noun: string) =>
  n + " " + noun + (n === 1 ? "" : "s");

type Groups = ReturnType<typeof sportGroups>;
// Rows reuse the legend's colors. Sports outside the top three share the last.
function sportColor(groups: Groups) {
  const named = groups.filter((g) => g.name !== other);
  return (sport: string) => {
    const i = named.findIndex((g) => g.name === sport);
    return palette[i < 0 ? 3 : i];
  };
}

function Summary({
  days,
  report,
  groups,
  workoutsReady,
}: {
  days: Morning[];
  report: Outcomes;
  groups: Groups;
  workoutsReady: boolean;
}) {
  const [info, setInfo] = useState(false);
  const sessions = days.flatMap((d) => d.workouts);
  const active = days.filter((d) => d.workouts.length).length;
  const rated = sessions.filter((w) => w.rating);
  const ratedDays = days.filter((d) => d.workouts.some((w) => w.rating));
  const energy = days.flatMap((d) =>
    d.energy != null && d.nextEnergy != null ? [d.nextEnergy - d.energy] : [],
  );
  const metrics = (
    [
      ["HRV", "ms", report.hrv],
      ["Resting HR", "bpm", report.resting],
    ] as const
  ).filter(([, , m]) => m.count >= minimumPairedDays);
  const next = metrics.length > 0 || energy.length >= minimumPairedDays;
  if (!workoutsReady && !next) return null;
  return (
    <View style={s.card}>
      {workoutsReady && (
        <>
          <Text style={dailyCard.kicker}>ON THESE {days.length} MORNINGS</Text>
          {sessions.length ? (
            <>
              <View style={s.hero}>
                <Text style={s.big}>{active}</Text>
                <View style={s.grow}>
                  <Text style={s.heading}>
                    of {days.length} days had a workout
                  </Text>
                  <Text style={s.meta}>
                    {plural(sessions.length, "workout")}
                    {active < days.length &&
                      " · " + plural(days.length - active, "day") + " without"}
                  </Text>
                </View>
              </View>
              <View style={s.bar}>
                {groups.map((g, i) => (
                  <View
                    key={g.name}
                    style={[
                      s.segment,
                      { flex: g.count, backgroundColor: palette[i] },
                    ]}
                  />
                ))}
              </View>
              <View style={s.legend}>
                {groups.map((g, i) => (
                  <View key={g.name} style={[s.row, s.legendCell]}>
                    <View style={[s.dot, { backgroundColor: palette[i] }]} />
                    <Text style={[s.key, s.grow]} numberOfLines={1}>
                      {g.name === other ? "Other" : shortActivity(g.name)}
                    </Text>
                    <Text style={[s.key, s.count]}>{g.count}</Text>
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
            </>
          ) : (
            <Text style={s.body}>No workouts recorded on these dates.</Text>
          )}
        </>
      )}
      {next && (
        <View style={[s.section, workoutsReady && s.rule]}>
          <View style={s.row}>
            <Text style={[dailyCard.kicker, s.grow, { color: c.fitness }]}>
              THE NEXT MORNING
            </Text>
            {!!metrics.length && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="How changes are calculated"
                accessibilityState={{ expanded: info }}
                hitSlop={10}
                onPress={() => setInfo(!info)}
                style={s.info}
              >
                <Text style={s.meta}>ⓘ</Text>
              </Pressable>
            )}
          </View>
          {info && !!metrics.length && (
            <Text style={s.caption}>
              Each change compares a matched morning with the next. Averages
              include only pairs with both readings.
            </Text>
          )}
          {energy.length >= minimumPairedDays && (
            <Text style={s.body}>
              Energy was higher on {energy.filter((x) => x > 0).length} of{" "}
              {energy.length} mornings with both check-ins.
            </Text>
          )}
          {metrics.map(([name, unit, m]) => (
            <View key={name} style={s.row}>
              <Text style={[s.body, s.grow]}>{name}</Text>
              <Text style={s.caption}>{m.count} pairs</Text>
              <Text style={s.value}>
                {sign(Number(m.mean!.toFixed(1)))} {unit}
              </Text>
            </View>
          ))}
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
        detail={time(d.sleep * 60) + " · " + d.hrv + "\u00a0ms"}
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
      {d.workouts.map((w, i) => {
        const info = [w.intensity, w.rating, w.satisfaction]
          .filter(Boolean)
          .join(" · ");
        return (
          <StoryStep
            key={i}
            label={shortActivity(w.sport)}
            detail={time(w.seconds)}
            color={c.accentText}
            last={!after && i === d.workouts.length - 1}
          >
            <Text style={info ? s.body : s.meta}>{info || "Not rated"}</Text>
            {w.note && <Text style={s.body}>“{w.note}”</Text>}
          </StoryStep>
        );
      })}
      {after && (
        <StoryStep
          label="Next morning"
          color={c.fitness}
          detail={displayDate(shiftDay(d.date, 1))}
          last
        >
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
          {d.nextEnergy != null && (
            <Text style={s.body}>Energy {d.nextEnergy}/5</Text>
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

type Metric = ReturnType<typeof explorerMetrics>[number];

function Workouts({
  day,
  colorOf,
  ratings,
}: {
  day: Morning;
  colorOf: (sport: string) => string;
  ratings: boolean;
}) {
  if (!day.workouts.length)
    return <Text style={s.rest}>No workout recorded</Text>;
  return (
    <View style={s.stack}>
      {day.workouts.map((w, i) => (
        <View key={i} style={s.row}>
          <View style={[s.dot, { backgroundColor: colorOf(w.sport) }]} />
          <Text style={[s.body, s.grow]}>
            {shortActivity(w.sport)}{" "}
            <Text style={s.muted}>{time(rounded(w.seconds))}</Text>
          </Text>
          {ratings && (
            <Text style={[s.key, s.rating, !w.satisfaction && s.muted]}>
              {w.satisfaction ?? "Not rated"}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

function reading(day: Morning, metric: Metric) {
  if (metric === "Next energy")
    return day.nextEnergy == null ? null : day.nextEnergy + "/5";
  return day.nextHrv == null ? null : sign(day.nextHrv - day.hrv) + "\u00a0ms";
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
  const metrics = explorerMetrics(days);
  const [choice, choose] = useState<Metric>();
  const metric = choice && metrics.includes(choice) ? choice : metrics[0];
  const [selection, select] = useState<number | null>();
  // The bar keeps the title and today's morning once the header scrolls away.
  const [compact, setCompact] = useState(false);
  const selected =
    selection === undefined && days.length === 1 ? days[0].date : selection;
  const showWorkouts =
    workoutsReady && (days.length === 1 || days.some((d) => d.workouts.length));
  const groups = sportGroups(days);
  const colorOf = sportColor(groups);
  const line =
    (today ? "Today" : morningDate.format(reference.date)) +
    " · Sleep " +
    time(reference.minutes * 60) +
    " · HRV\u00a0" +
    reference.hrv +
    "\u00a0ms";
  const empty = days.length
    ? null
    : available
      ? "No close matches"
      : "No comparable mornings";
  return (
    <View style={s.screen}>
      <View style={[s.topBar, compact && s.topEdge]}>
        {compact ? (
          <View style={s.grow}>
            <Text style={s.strong} numberOfLines={1}>
              Similar mornings
            </Text>
            <Text style={s.caption} numberOfLines={1}>
              {line}
            </Text>
          </View>
        ) : (
          <Text style={[dailyCard.kicker, s.grow]}>DÉJÀ VU</Text>
        )}
        <Pressable accessibilityRole="button" onPress={close} style={s.done}>
          <Text style={s.strong}>Done</Text>
        </Pressable>
      </View>
      <ScrollView
        style={s.grow}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > 64;
          if (past !== compact) setCompact(past);
        }}
        contentContainerStyle={s.content}
      >
        <View style={s.header}>
          <Text accessibilityRole="header" style={s.title}>
            Similar mornings
          </Text>
          <Text style={s.meta}>{line}</Text>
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
              <Summary
                days={days}
                report={report}
                groups={groups}
                workoutsReady={workoutsReady}
              />
            )}
            <View>
              <View style={s.subhead}>
                <View style={s.row}>
                  <Text style={[s.heading, s.grow]}>
                    {days.length === 1
                      ? "One similar morning"
                      : days.length + " mornings"}
                  </Text>
                  {days.length > 1 && (
                    <Text style={s.caption}>Newest first</Text>
                  )}
                </View>
                {metrics.length > 1 && (
                  <View style={s.switcher}>
                    {metrics.map((m) => (
                      <Pressable
                        key={m}
                        accessibilityRole="button"
                        accessibilityLabel={
                          m === "Satisfaction" ? "Workout satisfaction" : m
                        }
                        accessibilityState={{ selected: m === metric }}
                        onPress={() => choose(m)}
                        style={[s.option, m === metric && s.active]}
                      >
                        <Text
                          style={[
                            s.caption,
                            s.optionLabel,
                            m === metric && s.chosen,
                          ]}
                        >
                          {m}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {metrics.length === 1 && (
                  <Text style={s.caption}>
                    {metric === "Next HRV"
                      ? "HRV change the next morning"
                      : metric === "Next energy"
                        ? "Energy the next morning"
                        : "Workout satisfaction"}
                  </Text>
                )}
              </View>
              {days.map((d) => {
                const open = selected === d.date;
                const value =
                  metric && metric !== "Satisfaction"
                    ? reading(d, metric)
                    : null;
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
                      <View style={s.dateRow}>
                        <Text style={[s.strong, s.grow]}>
                          {displayDate(d.date)}
                        </Text>
                        {metric && metric !== "Satisfaction" && (
                          <Text
                            accessibilityLabel={
                              metric + ", " + (value ?? "No reading")
                            }
                            style={[s.value, value === null && s.muted]}
                          >
                            {value ?? "–"}
                          </Text>
                        )}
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
                        <Workouts
                          day={d}
                          colorOf={colorOf}
                          ratings={metric === "Satisfaction"}
                        />
                      )}
                      {!open && d.note && (
                        <Text numberOfLines={1} style={s.quote}>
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
  screen: { flex: 1, paddingTop: 10, backgroundColor: c.background },
  // The scroll indicator sits at the screen edge, clear of the chevrons.
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: 40 },
  topBar: {
    minHeight: 52,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "transparent",
  },
  topEdge: { borderBottomColor: c.tileEdge },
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
  caption: {
    fontSize: 13,
    lineHeight: 18,
    color: c.muted,
    fontVariant: ["tabular-nums"],
  },
  muted: { color: c.muted },
  quote: { fontSize: 14, lineHeight: 20, color: c.easier },
  rest: { fontSize: 15, lineHeight: 21, color: c.steel },
  key: { fontSize: 14, lineHeight: 19, color: c.text },
  count: { color: c.muted, fontVariant: ["tabular-nums"] },
  link: { fontSize: 14, lineHeight: 20, color: c.easier },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1 },
  stack: { gap: 4 },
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
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  big: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: "800",
    color: c.text,
    fontVariant: ["tabular-nums"],
  },
  bar: { flexDirection: "row", gap: 4 },
  segment: { height: 7, borderRadius: 4 },
  legend: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  legendCell: { width: "50%", paddingRight: 16 },
  dot: { height: 8, width: 8, borderRadius: 4 },
  section: { gap: 8 },
  rule: { borderTopColor: c.tileEdge, borderTopWidth: 1, paddingTop: 12 },
  value: {
    color: c.text,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "right",
    minWidth: 64,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  subhead: { gap: 8, paddingBottom: 10 },
  item: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  entry: { gap: 5, paddingVertical: 14 },
  dateRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  rating: {
    fontWeight: "600",
    maxWidth: "45%",
    textAlign: "right",
    marginRight: 30,
  },
  info: {
    minWidth: 24,
    minHeight: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  switcher: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 14,
    backgroundColor: c.panel,
  },
  option: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 11,
  },
  optionLabel: { textAlign: "center", fontWeight: "600" },
  chosen: { color: c.text },
  active: { backgroundColor: c.secondaryAction },
  detail: {
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
});
