import { useState, useCallback, useMemo } from "react";
import {
  Pressable,
  Text,
  View,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { colors as c } from "../colors";
import { dailyCard } from "../dailyCard";
import { StoryStep, StoryText } from "../StoryStep";
import { Chevron } from "../Chevron";
import { weeklyLoadText } from "../health/overview";
import { RecentLoadRow } from "../health/RecentLoadRow";
import { loadBefore, type RecentLoad } from "../health/recentLoad";
import { shiftDay } from "../health/dayNavigation";
import { workoutDuration } from "../health/formatWorkout";
import { similarWeeks, type Weeks, type Week } from "./match";
import { weekContext, type Index } from "./readTraining";
import { Sheet, date, s, useRead } from "./shared";

const dayLetter = new Intl.DateTimeFormat("en-GB", { weekday: "narrow" });
const short = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
const sportColors = {
  Swim: c.easier,
  Bike: c.accentText,
  Run: c.text,
  Other: c.fitness,
};
type Kind = keyof typeof sportColors;
function sport(activity: string): Kind {
  if (activity === "Cycling") return "Bike";
  if (activity === "Running") return "Run";
  if (activity === "Swimming") return "Swim";
  return "Other";
}
const span = (week: Week) =>
  short.format(week.start) + " – " + date.format(week.days[6].date);
const duration = (seconds: number) =>
  workoutDuration(seconds < 60 ? seconds : Math.round(seconds / 60) * 60);
const peak = (w: Week) => Math.max(...w.days.map((d) => d.seconds));
const weekLabel = (n: number) =>
  n === 1 ? "1 week like this one" : n + " weeks like this one";

function Bars({
  week,
  scale,
  mini = false,
}: {
  week: Week;
  scale: number;
  mini?: boolean;
}) {
  const height = mini ? 34 : 60;
  const key = new Map<Kind, number>();
  const columns = week.days.map((day) => {
    const groups = new Map<Kind, number>();
    for (const w of day.sessions) {
      const kind = sport(w.activity);
      groups.set(kind, (groups.get(kind) ?? 0) + w.seconds);
      key.set(kind, (key.get(kind) ?? 0) + w.seconds);
    }
    return (
      <View key={day.date} style={{ flex: 1, gap: 4 }}>
        <View style={{ height, justifyContent: "flex-end", gap: 1 }}>
          {!groups.size && (
            <View
              style={{ height: 2, borderRadius: 1, backgroundColor: c.steel }}
            />
          )}
          {[...groups].map(([kind, seconds]) => (
            <View
              key={kind}
              style={{
                height: Math.max(3, (seconds / scale) * height - 1),
                backgroundColor: sportColors[kind],
                borderRadius: 3,
              }}
            />
          ))}
        </View>
        {!mini && (
          <Text style={{ textAlign: "center", fontSize: 11, color: c.muted }}>
            {dayLetter.format(day.date)}
          </Text>
        )}
      </View>
    );
  });
  return (
    <View style={{ gap: 7 }}>
      <View
        style={{ flexDirection: "row", gap: 4 }}
        accessible={!mini}
        accessibilityLabel={week.days
          .map(
            (d) =>
              short.format(d.date) +
              ", " +
              (d.seconds ? duration(d.seconds) : "no workouts recorded"),
          )
          .join(". ")}
      >
        {columns}
      </View>
      {!mini && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: 14,
            rowGap: 4,
          }}
        >
          {[...key].map(([kind, seconds]) => (
            <View key={kind} style={styles.inline}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  backgroundColor: sportColors[kind],
                  borderRadius: 2,
                }}
              />
              <Text style={s.caption}>
                {kind} {duration(seconds)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

type Match = Weeks["matches"][number];
function Recovery({ week }: { week: Week }) {
  const values = useRead(
    useCallback((signal: AbortSignal) => weekContext(week, signal), [week]),
  );
  if (!values)
    return (
      <Text style={s.note}>
        {values === undefined
          ? "Reading mornings…"
          : "Morning data unavailable"}
      </Text>
    );
  const changes = (
    [
      ["HRV", values.hrv, " ms"],
      ["Energy", values.energy, " pts"],
    ] as const
  ).flatMap(([label, { pairs, delta }, unit]) => {
    if (delta === null) return [];
    const value = Number(delta.toFixed(1));
    return [
      `${label} ${value > 0 ? "+" : ""}${value}${unit} · ${pairs} paired days`,
    ];
  });
  return (
    <Text style={s.note}>
      {changes.length
        ? changes.join("\n")
        : "Fewer than 3 paired mornings for HRV or energy."}
    </Text>
  );
}

function HistoricalLoad({ week }: { week: Week }) {
  const load = useRead(
    useCallback(
      async (signal: AbortSignal) => {
        const { readLoadRecords } = await import("../health/workouts");
        const end = shiftDay(week.start, 7);
        const ids = new Set(
          week.days.flatMap((d) => d.sessions.map((w) => w.id)),
        );
        const records = await readLoadRecords(
          week.start,
          end,
          signal,
          undefined,
          ids,
        );
        if (records.length !== ids.size || signal.aborted) return null;
        const { week: total } = loadBefore(end, records);
        if (!total.complete || total.points === null) return null;
        return (
          Math.round(total.points) +
          " pts" +
          (total.estimated ? " (estimated)" : "")
        );
      },
      [week],
    ),
  );
  return (
    <Text style={s.note}>
      {week.count} workouts over {week.active} days{load ? " · " + load : ""}
    </Text>
  );
}

function Comparison({ match, scale }: { match: Match; scale: number }) {
  const { week, after } = match;
  return (
    <View style={s.group}>
      <View style={s.line}>
        <Text style={s.strong}>{span(week)}</Text>
        <Text style={s.strong}>{duration(week.seconds)}</Text>
      </View>
      <Bars week={week} scale={scale} />
      <HistoricalLoad week={week} />
      <Text style={s.strong}>
        Following week ·{" "}
        {after ? duration(after.seconds) : "Volume unavailable"}
      </Text>
      <Recovery week={week} />
    </View>
  );
}

function WeekStory({
  weeks,
  summary,
}: {
  weeks: Weeks;
  summary: ReturnType<typeof weeklyLoadText>;
}) {
  const [all, setAll] = useState(false);
  const { current, matches } = weeks;
  const [best, ...others] = matches;
  const recorded = matches.flatMap((m) =>
    m.after ? [{ week: m.week, after: m.after }] : [],
  );
  const lower = recorded.filter(
    ({ week, after }) => after.seconds < week.seconds,
  ).length;
  const spanSeconds = matches.map((m) => m.week.seconds);
  const low = Math.min(...spanSeconds),
    high = Math.max(...spanSeconds);
  const range =
    low === high ? duration(low) : duration(low) + " to " + duration(high);
  const scale = Math.max(peak(current), ...matches.map((m) => peak(m.week)));
  return (
    <View style={dailyCard.report}>
      <View style={{ gap: 4 }}>
        <Text style={dailyCard.kicker}>DÉJÀ VU · LAST 7 DAYS</Text>
        <Text accessibilityRole="header" style={dailyCard.title}>
          {best ? weekLabel(matches.length) : "Your training week"}
        </Text>
        <Text style={s.note}>
          Up to five earlier weeks with similar training time and sport mix.
          Bars show recorded time by day.
        </Text>
      </View>
      <View>
        <StoryStep label="This week" detail={span(current)} color={c.unchanged}>
          <View style={s.group}>
            <Bars week={current} scale={scale} />
            <StoryText>{`You logged *${duration(current.seconds)}* across *${current.count} ${current.count === 1 ? "workout" : "workouts"}* on *${current.active} ${current.active === 1 ? "day" : "days"}*.`}</StoryText>
            <Text style={s.note}>
              {[summary.score, summary.detail].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </StoryStep>
        <StoryStep label="Back then" color={c.accentText} last={!best}>
          <StoryText>
            {best
              ? matches.length === 1
                ? `You logged *${duration(best.week.seconds)}* in the week starting *${date.format(best.week.start)}*.`
                : `Across these *${matches.length} weeks*, you logged ${range} of training per week.`
              : current.active < 2
                ? "Comparisons need workouts on at least two days in the selected week."
                : "No similar seven-day blocks found in the previous 51 weeks."}
          </StoryText>
        </StoryStep>
        {best && (
          <>
            <StoryStep label="The week after" color={c.easier}>
              <StoryText>
                {recorded.length === 1
                  ? `You logged *${duration(recorded[0].after.seconds)}* in the following week.`
                  : recorded.length
                    ? `You logged less time after *${lower} of ${recorded.length}* weeks with follow-up workouts.`
                    : "No complete training times were available for the following weeks."}
              </StoryText>
            </StoryStep>
            <StoryStep label="Closest match" color={c.fitness} last>
              <Comparison match={best} scale={scale} />
            </StoryStep>
          </>
        )}
      </View>
      {!!others.length && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: all }}
          onPress={() => setAll(!all)}
          style={({ pressed }) => [s.button, pressed && { opacity: 0.75 }]}
        >
          <Text style={s.buttonText}>
            {all ? "Hide other weeks" : `See all ${matches.length} weeks`}
          </Text>
          <Chevron expanded={all} color={c.background} />
        </Pressable>
      )}
      {all &&
        others.map((m) => (
          <View key={m.week.start} style={s.divider}>
            <Comparison match={m} scale={scale} />
          </View>
        ))}
      <Text style={s.caption}>
        Weeks use the same weekdays, within 25% of recorded time and with at
        least 70% overlap in time by sport. Similar daily patterns rank higher.
        A flat mark means no workout was recorded.
      </Text>
      {best && (
        <Text style={s.caption}>
          Changes compare each weekday with the same day the following week. HRV
          and energy each need at least three pairs.
        </Text>
      )}
    </View>
  );
}

export function WeekEntry({
  load,
  index,
  day,
}: {
  load: RecentLoad | null | undefined;
  index: Index | null | undefined;
  day: number;
}) {
  const [open, setOpen] = useState(false);
  const weeks = useMemo(
    () => index && similarWeeks(day, index.records),
    [day, index],
  );
  const { width, fontScale } = useWindowDimensions();
  if (
    !weeks ||
    !weeks.current.complete ||
    !weeks.current.count ||
    load === undefined
  )
    return <RecentLoadRow load={load} />;
  const summary = weeklyLoadText(load);
  const current = weeks.current;
  const label = weeks.matches.length
    ? weekLabel(weeks.matches.length)
    : "Explore this week";
  const detail =
    load && (!load.week.complete || load.week.estimated)
      ? summary.detail
      : null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens similar weeks"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.entry, pressed && { opacity: 0.7 }]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <View style={[styles.inline, { flexWrap: "wrap" }]}>
            <Text style={styles.label}>
              {summary.score ? "Load" : "Time"} · 7 days
            </Text>
            <Text style={styles.number}>
              {summary.score ?? duration(current.seconds)}
            </Text>
          </View>
          {!!detail && <Text style={s.caption}>{detail}</Text>}
          <View style={styles.inline}>
            <Text style={styles.link}>{label}</Text>
            <Chevron direction="right" color={c.fitness} />
          </View>
        </View>
        {width >= 350 && fontScale <= 1.2 && (
          <View style={{ width: 84, gap: 2 }}>
            <Bars mini week={current} scale={peak(current)} />
            <Text style={{ color: c.muted, fontSize: 11, textAlign: "center" }}>
              Daily time
            </Text>
          </View>
        )}
      </Pressable>
      {open && (
        <Sheet title="Similar weeks" close={() => setOpen(false)}>
          <WeekStory weeks={weeks} summary={summary} />
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: "row", gap: 6, alignItems: "center" },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 4,
  },
  label: { color: c.muted, fontSize: 13, fontWeight: "600" },
  number: {
    color: c.text,
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  link: { fontSize: 14, color: c.fitness, fontWeight: "600", flexShrink: 1 },
});
