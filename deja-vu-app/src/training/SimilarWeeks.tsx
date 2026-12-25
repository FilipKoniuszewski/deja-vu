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
import { RecentLoadRow } from "../health/RecentLoadRow";
import { loadBefore, type DailyLoad } from "../health/recentLoad";
import { shiftDay } from "../health/dayNavigation";
import { workoutDuration } from "../health/formatWorkout";
import { similarWeeks, type Weeks, type Week } from "./match";
import {
  longestRun,
  weekProfile,
  weekContext,
  type Index,
} from "./readTraining";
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
  n === 1 ? "1 similar week" : n + " similar weeks";

function Column({
  groups,
  height,
  scale,
}: {
  groups: Map<Kind, number>;
  height: number;
  scale: number;
}) {
  return (
    <View style={{ height, justifyContent: "flex-end", gap: 1 }}>
      {!groups.size && (
        <View
          style={{ height: 2, borderRadius: 1, backgroundColor: c.steel }}
        />
      )}
      {[...groups].map(([kind, value], i) => (
        <View
          key={kind}
          style={{
            height: Math.max(3, (value / scale) * height - (i ? 1 : 0)),
            backgroundColor: sportColors[kind],
            borderRadius: 3,
          }}
        />
      ))}
    </View>
  );
}

const chartHeight = 36;
const slot = 8;

// Each scored workout is its own segment on one points scale. A workout
// without a score is a faint placeholder segment, so missing points never
// look like rest.
function LoadBars({ chart }: { chart: DailyLoad["chart"] }) {
  const perPoint = Math.min(
    ...chart.flatMap((day) => {
      const total = day.reduce((sum, w) => sum + (w.points ?? 0), 0);
      const missing = day.filter((w) => w.points === null).length;
      return total ? [(chartHeight - missing * (slot + 1)) / total] : [];
    }),
  );
  return (
    <View accessible={false} style={styles.bars}>
      {chart.map((day, i) => (
        <View key={i} style={styles.column}>
          {day.map((w, j) =>
            w.points === null ? <View key={j} style={styles.slot} /> : null,
          )}
          {day.map((w, j) =>
            w.points === null ? null : (
              <View
                key={j}
                style={{
                  height: Math.max(3, w.points * perPoint - 1),
                  borderRadius: 3,
                  backgroundColor: sportColors[sport(w.activity)],
                }}
              />
            ),
          )}
          {!day.length && <View style={styles.rest} />}
        </View>
      ))}
    </View>
  );
}

function Bars({ week, scale }: { week: Week; scale: number }) {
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
        <Column groups={groups} height={60} scale={scale} />
        <Text style={{ textAlign: "center", fontSize: 11, color: c.muted }}>
          {dayLetter.format(day.date)}
        </Text>
      </View>
    );
  });
  return (
    <View style={{ gap: 7 }}>
      <View
        style={{ flexDirection: "row", gap: 4 }}
        accessible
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
    </View>
  );
}

type Match = Weeks["matches"][number];
function Recovery({ week }: { week: Week }) {
  const values = useRead(
    useCallback((signal: AbortSignal) => weekContext(week, signal), [week]),
  );
  if (!values) return null;
  const changes = (
    [
      ["HRV", values.hrv, " ms"],
      ["Resting HR", values.resting, " bpm"],
      ["Energy", values.energy, " pts"],
    ] as const
  ).flatMap(([label, { pairs, delta }, unit]) => {
    if (delta === null) return [];
    const value = Number(delta.toFixed(1));
    return [
      `${label} ${value > 0 ? "+" : ""}${value}${unit} · ${pairs} paired days`,
    ];
  });
  return changes.length ? (
    <Text style={s.note}>{changes.join("\n")}</Text>
  ) : null;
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
        const profile = weekProfile(records);
        return (
          Math.round(total.points) +
          " pts" +
          (total.estimated ? " (estimated)" : "") +
          (profile ? "\n" + profile : "")
        );
      },
      [week],
    ),
  );
  const run = longestRun(week);
  return (
    <Text style={s.note}>
      {week.count} workouts · {week.active} days
      {run > 1 ? " · " + run + " consecutive" : ""}
      {load ? " · " + load : ""}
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
        Following week · {after ? duration(after.seconds) : "Time unavailable"}
      </Text>
      <Recovery week={week} />
    </View>
  );
}

function WeekStory({ weeks }: { weeks: Weeks }) {
  const [all, setAll] = useState(false);
  const { current, total, matches } = weeks;
  const capped = total > matches.length;
  const [best, ...others] = matches;
  const recorded = matches.flatMap((m) =>
    m.after ? [{ week: m.week, after: m.after }] : [],
  );
  const lower = recorded.filter(
    ({ week, after }) => after.seconds < week.seconds,
  ).length;
  const scale = Math.max(peak(current), ...matches.map((m) => peak(m.week)));
  return (
    <View style={dailyCard.report}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={dailyCard.title}>
          {best ? weekLabel(total) : "Your training week"}
        </Text>
        <Text style={s.note}>
          {capped
            ? `Showing the ${matches.length} closest matches by training time, sport mix and daily pattern.`
            : "Training time by day and sport"}
        </Text>
      </View>
      <View>
        <StoryStep
          label="Last full week"
          detail={span(current)}
          color={c.unchanged}
          last={!best}
        >
          <View style={s.group}>
            <Bars week={current} scale={scale} />
            <Text style={s.strong}>{duration(current.seconds)}</Text>
            <HistoricalLoad week={current} />
          </View>
        </StoryStep>
        {!best && (
          <Text style={s.note}>No similar weeks found in the past year.</Text>
        )}
        {best && (
          <>
            <StoryStep
              label={
                capped ? "The week after · closest matches" : "The week after"
              }
              color={c.easier}
            >
              <StoryText>
                {recorded.length === 1
                  ? `You logged *${duration(recorded[0].after.seconds)}* in the following week.`
                  : recorded.length
                    ? `Training time fell after *${lower} of ${recorded.length}* similar weeks.`
                    : "No follow-up training time recorded."}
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
            {all
              ? "Hide other weeks"
              : capped
                ? `See the ${matches.length} closest weeks`
                : `See all ${matches.length} weeks`}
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
    </View>
  );
}

export function WeekEntry({
  daily,
  index,
  day,
}: {
  daily: DailyLoad | null | undefined;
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
    weeks.current.active < 2 ||
    daily === undefined
  )
    return <RecentLoadRow load={daily === null ? null : daily?.load} />;
  const week = daily?.load.week;
  const link = weeks.total
    ? "Last week · " + weekLabel(weeks.total)
    : "Explore last week";
  const score = daily?.score ?? "—";
  const coverage =
    week?.sessions && week.measured < week.sessions
      ? `${week.measured} of ${week.sessions} scored`
      : null;
  const chart = daily?.chart && (width - 84) / fontScale >= 285;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          "Training load, previous 7 days",
          score === "—"
            ? "no score"
            : (week?.estimated ? "estimated " : "") + score + " points",
          coverage &&
            `based on ${week!.measured} of ${week!.sessions} workouts`,
          link,
        ]
          .filter(Boolean)
          .join(", ")}
        accessibilityHint="Opens similar weeks"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.entry, pressed && { opacity: 0.65 }]}
      >
        <View style={{ flexShrink: 1, gap: 2 }}>
          <View style={styles.entryHead}>
            <Text style={styles.loadLabel}>Load · 7 days</Text>
            <Text style={styles.load}>
              {score}
              <Text style={styles.unit}> pts</Text>
            </Text>
            {!chart && !!coverage && (
              <Text style={styles.unit}>{coverage}</Text>
            )}
          </View>
          <View style={styles.inline}>
            <Text style={styles.link}>{link}</Text>
            <Chevron direction="right" color={c.fitness} />
          </View>
        </View>
        {chart && (
          <View style={styles.chart}>
            <LoadBars chart={daily.chart} />
            {!!coverage && <Text style={styles.coverage}>{coverage}</Text>}
          </View>
        )}
      </Pressable>
      {open && (
        <Sheet title="Similar weeks" close={() => setOpen(false)}>
          <WeekStory weeks={weeks} />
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
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 4,
    minHeight: 48,
  },
  // Label and value wrap as whole units on narrow screens.
  entryHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 8,
  },
  loadLabel: { color: c.muted, fontSize: 13, fontWeight: "600" },
  load: {
    color: c.text,
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  unit: { color: c.muted, fontSize: 12, fontWeight: "600" },
  chart: { alignItems: "flex-end", gap: 4 },
  coverage: {
    color: c.muted,
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  bars: { width: 84, height: chartHeight, flexDirection: "row", gap: 4 },
  column: { flex: 1, justifyContent: "flex-end", gap: 1 },
  slot: {
    height: slot,
    borderRadius: 3,
    backgroundColor: c.steel,
    opacity: 0.4,
  },
  rest: { height: 2, borderRadius: 1, backgroundColor: c.steel },
  link: {
    flexShrink: 1,
    color: c.fitness,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
  },
});
