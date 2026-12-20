import { useState, useCallback } from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { colors as c } from "../colors";
import { dailyCard } from "../dailyCard";
import { StoryStep } from "../StoryStep";
import { shiftDay } from "../health/dayNavigation";
import {
  clock,
  workoutDistance,
  workoutDuration,
} from "../health/formatWorkout";
import { feedbackText } from "../health/dayText";
import { basis, pace, positive, type Measured, type Workout } from "./match";
import { matchingWorkouts, workoutContext, type Index } from "./readTraining";
import { Sheet, date, s, useRead } from "./shared";

function description(w: Measured) {
  const speed = basis(w) === "pace" ? Math.round(pace(w)!) : null;
  return [
    workoutDuration(w.seconds),
    positive(w.meters) && workoutDistance(w.meters),
    positive(w.watts) && w.watts + " W",
    speed &&
      Math.floor(speed / 60) +
        ":" +
        String(speed % 60).padStart(2, "0") +
        (w.activity === "Swimming" ? " /100 m" : " /km"),
    positive(w.averageHR) && w.averageHR + " bpm avg",
  ]
    .filter(Boolean)
    .map((value) => String(value).replace(/ /g, "\u00a0"))
    .join(" · ");
}
function criteria(w: Measured) {
  const method = basis(w);
  return (
    w.activity +
    " · duration within 20%" +
    (method === "duration"
      ? ""
      : " · " +
        method +
        " within " +
        { pace: 10, power: 12, distance: 20 }[method] +
        "%")
  );
}

function countText(w: Workout, count: number) {
  const noun = w.cycling
    ? "ride"
    : w.activity === "Running"
      ? "run"
      : w.activity === "Swimming"
        ? "swim"
        : "workout";
  return count + " " + noun + (count === 1 ? "" : "s") + " like this";
}

// One axis for average HR. A dot represents a workout, not an interval in
// time. Stacking tied readings keeps them countable.
function HeartRange({
  current,
  matches,
}: {
  current: Measured;
  matches: Measured[];
}) {
  const earlier = matches.map((w) => w.averageHR).filter(positive);
  const hr = current.averageHR;
  if (!positive(hr) || !earlier.length)
    return <Text style={s.caption}>{criteria(current)}</Text>;
  const low = Math.min(...earlier),
    high = Math.max(...earlier);
  const from = Math.min(low, hr),
    to = Math.max(high, hr);
  if (from === to && earlier.length === matches.length) {
    return (
      <Text style={s.caption}>
        Same average HR across all {matches.length + 1} workouts ·{" "}
        <Text style={s.strong}>
          {hr}
          {"\u00a0"}bpm
        </Text>
      </Text>
    );
  }
  const range = low === high ? String(low) : low + "–" + high;
  const left = (v: number): `${number}%` =>
    `${50 + (100 * (v - (from + to) / 2)) / Math.max(12, to - from)}%`;
  const dots = earlier.map((v, i) => ({
    v,
    stack: earlier.slice(0, i).filter((n) => n === v).length,
  }));
  return (
    <View style={{ gap: 4 }}>
      {earlier.length > 1 && from !== to && (
        <View
          accessible={false}
          style={{
            marginHorizontal: 7,
            height: 24 + Math.max(...dots.map((d) => d.stack)) * 6,
          }}
        >
          <View style={styles.axis} />
          {dots.map(({ v, stack }, i) => (
            <View
              key={i}
              style={[styles.dot, { left: left(v), bottom: 6 + stack * 6 }]}
            />
          ))}
          <View style={[styles.marker, { left: left(hr) }]} />
        </View>
      )}
      <Text style={s.caption}>
        Avg HR ·{" "}
        <Text style={{ color: c.accentText, fontWeight: "700" }}>
          {hr}
          {"\u00a0"}bpm
        </Text>{" "}
        this time ·{" "}
        <Text style={{ color: c.text, fontWeight: "700" }}>
          {range}
          {"\u00a0"}bpm
        </Text>{" "}
        earlier
        {earlier.length < matches.length
          ? ` (${earlier.length} of ${matches.length})`
          : ""}
      </Text>
    </View>
  );
}

function EarlierWorkout({ item, cutoff }: { item: Measured; cutoff: number }) {
  const context = useRead(
    useCallback(
      (signal: AbortSignal) => workoutContext(item, cutoff, signal),
      [item, cutoff],
    ),
  );
  const before = context?.before,
    after = context?.after;
  const metrics = [
    before?.hrv &&
      after?.hrv &&
      `HRV ${Math.round(before.hrv)} → ${Math.round(after.hrv)} ms`,
    before?.energy &&
      after?.energy &&
      `Energy ${before.energy} → ${after.energy}/5`,
  ].filter(Boolean);
  return (
    <View style={s.divider}>
      <Text style={s.strong}>
        {date.format(item.start)} · {clock.format(item.start)}
      </Text>
      <Text style={s.note}>{description(item)}</Text>
      {context === undefined && (
        <Text style={s.caption}>Reading morning data…</Text>
      )}
      {context?.feedback && (
        <Text style={s.note}>{feedbackText(context.feedback)}</Text>
      )}
      {!!context?.feedback?.note && (
        <Text style={{ color: c.fitness, fontSize: 15, lineHeight: 21 }}>
          “{context.feedback.note}”
        </Text>
      )}
      {!!metrics.length && <Text style={s.note}>{metrics.join(" · ")}</Text>}
    </View>
  );
}

export function SimilarWorkouts({
  item,
  today,
  index,
}: {
  item: Measured;
  today: Workout[];
  index: Index | null | undefined;
}) {
  const [open, setOpen] = useState(false);
  const read = useCallback(
    (signal: AbortSignal) => matchingWorkouts(item, today, index!, signal),
    [item, today, index],
  );
  const matches = useRead(index ? read : undefined);
  if (index === null || matches === null)
    return <Text style={s.caption}>Workout history unavailable.</Text>;
  if (!matches) return null;
  if (!matches.length)
    return (
      <Text style={s.caption}>No similar workouts found in the past year.</Text>
    );
  const title = countText(item, matches.length);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Compare earlier sessions"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.divider, pressed && { opacity: 0.65 }]}
      >
        <View style={styles.head}>
          <View style={{ width: 16, height: 12 }}>
            <View style={styles.ring} />
            <View style={[styles.ring, { left: 5 }]} />
          </View>
          <Text style={[s.strong, { flex: 1, fontSize: 14 }]}>{title}</Text>
          <Text style={s.link}>Compare</Text>
        </View>
        <HeartRange current={item} matches={matches} />
      </Pressable>
      {open && (
        <Sheet title="Similar workouts" close={() => setOpen(false)}>
          <View style={dailyCard.report}>
            <View style={{ gap: 5 }}>
              <Text style={dailyCard.kicker}>DÉJÀ VU · PAST YEAR</Text>
              <Text style={dailyCard.title}>{title}</Text>
              <Text style={s.note}>
                {criteria(item)}. Similar workout order gets priority.
              </Text>
            </View>
            <StoryStep
              color={c.accentText}
              label="This workout"
              detail={date.format(item.start)}
              last
            >
              <Text style={s.strong}>{description(item)}</Text>
            </StoryStep>
            <HeartRange current={item} matches={matches} />
            <Text style={s.note}>
              Closest matches first, up to six. Arrows compare the workout
              morning with the next morning when both were recorded.
            </Text>
            {matches.map((w) => (
              <EarlierWorkout
                key={w.id}
                item={w}
                cutoff={shiftDay(item.start, 0)}
              />
            ))}
          </View>
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 26 },
  ring: {
    position: "absolute",
    width: 11,
    height: 11,
    borderRadius: 6,
    borderColor: c.fitness,
    borderWidth: 1.3,
  },
  axis: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 9,
    height: 1,
    backgroundColor: c.tileEdge,
  },
  dot: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 4,
    marginLeft: -3.5,
    backgroundColor: c.steel,
  },
  marker: {
    position: "absolute",
    bottom: 3,
    width: 13,
    height: 13,
    borderRadius: 7,
    marginLeft: -6.5,
    borderWidth: 2,
    borderColor: c.accentText,
  },
});
