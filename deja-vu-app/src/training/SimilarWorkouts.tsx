import { useState, useCallback } from "react";
import { PixelRatio, Pressable, Text, View, StyleSheet } from "react-native";
import { colors as c } from "../colors";
import { Chevron } from "../Chevron";
import { shiftDay } from "../health/dayNavigation";
import {
  clock,
  workoutDistance,
  workoutDuration,
  workoutPace,
} from "../health/formatWorkout";
import { feedbackText } from "../health/dayText";
import { heartText, noun, sameYear, withHeart, type Rated } from "./heartText";
import { basis, positive, type Measured, type Workout } from "./match";
import { matchingWorkouts, workoutContext, type Index } from "./readTraining";
import { date, s, useRead } from "./shared";

function description(w: Measured) {
  const speed = basis(w) === "pace" ? workoutPace(w) : null;
  return [
    workoutDuration(w.seconds),
    positive(w.meters) && workoutDistance(w.meters),
    positive(w.watts) && w.watts + " W",
    speed && speed.value + " " + speed.per,
    positive(w.averageHR) && w.averageHR + " bpm avg",
  ]
    .filter(Boolean)
    .map((value) => String(value).replace(/ /g, "\u00a0"))
    .join(" · ");
}
function criteria(w: Measured) {
  const method = basis(w);
  return method === "duration"
    ? "Similar duration"
    : "Similar duration and " + method;
}

export function countText(w: Workout, count: number) {
  return count + " " + noun(w) + (count === 1 ? "" : "s") + " like this";
}

const tick = new Intl.DateTimeFormat("en-GB", { month: "short" });
// Across a year boundary two points can share a month, so name the year.
const yearTick = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "2-digit",
});
/** A polyline drawn with rotated views. */
function Line({ points }: { points: [number, number][] }) {
  return points.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = points[i];
    const length = Math.hypot(x2 - x1, y2 - y1);
    return (
      <View
        key={i}
        style={[
          styles.segment,
          {
            left: (x1 + x2) / 2 - length / 2 - 0.5,
            top: (y1 + y2) / 2 - 0.75,
            width: length + 1,
            transform: [{ rotate: Math.atan2(y2 - y1, x2 - x1) + "rad" }],
          },
        ]}
      />
    );
  });
}

// Earlier average HR in date order, then this workout, each with its value
// above and its month below.
function HeartTrail({
  earlier,
  current,
}: {
  earlier: Rated[];
  current: Rated;
}) {
  const [width, setWidth] = useState(0);
  const points = [...earlier, current];
  const values = points.map((w) => w.averageHR);
  const low = Math.min(...values),
    high = Math.max(...values);
  const column = width / points.length;
  const x = (i: number) => column * (i + 0.5);
  const y = (v: number) =>
    high === low
      ? trailTop + trailSpan / 2
      : trailTop + trailSpan * (1 - (v - low) / (high - low));
  const last = points.length - 1;
  const yearly = !sameYear(points[0].start, current.start);
  return (
    <View
      accessible
      accessibilityLabel={
        "Average heart rate. " +
        points
          .map(
            (w, i) =>
              (i === last ? "This workout" : date.format(w.start)) +
              ", " +
              w.averageHR +
              " bpm",
          )
          .join(". ")
      }
      style={{ height: trailTop + trailSpan + 30 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <>
          <Line points={values.map((v, i) => [x(i), y(v)])} />
          {points.map((w, i) => {
            const now = i === last;
            return (
              <View key={w.id} pointerEvents="none">
                <View
                  style={[
                    now ? styles.marker : styles.dot,
                    { left: x(i), top: y(w.averageHR) - (now ? 6.5 : 3.5) },
                  ]}
                />
                <Text
                  style={[
                    styles.value,
                    { left: x(i) - 20, top: y(w.averageHR) - (now ? 25 : 22) },
                    now && { color: c.accentText },
                  ]}
                >
                  {w.averageHR}
                </Text>
                <Text
                  style={[
                    styles.tick,
                    { left: x(i) - 24, top: trailTop + trailSpan + 14 },
                    now && { color: c.text, fontWeight: "700" },
                  ]}
                >
                  {now ? "This" : (yearly ? yearTick : tick).format(w.start)}
                </Text>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}
const trailTop = 26;
const trailSpan = 44;

/** Bold figures between *asterisks*, kept on one line. */
function Figures({ text }: { text: string }) {
  return (
    <Text style={s.caption}>
      {text.split(/\*(.+?)\*/g).map((part, i) =>
        i % 2 ? (
          <Text key={i} style={{ color: c.text, fontWeight: "700" }}>
            {part.replace(/ /g, "\u00a0")}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function HeartHistory({
  current,
  matches,
}: {
  current: Measured;
  matches: Measured[];
}) {
  const hr = current.averageHR;
  const earlier = withHeart(matches);
  if (!positive(hr) || !earlier.length)
    return (
      <Text style={s.caption}>
        {!positive(hr)
          ? `No heart rate recorded for this ${noun(current)}.`
          : `No heart rate recorded for the earlier ${noun(current)}${matches.length === 1 ? "" : "s"}.`}
      </Text>
    );
  const now = { ...current, averageHR: hr };
  return (
    <View style={s.group}>
      {earlier.length > 1 && <HeartTrail earlier={earlier} current={now} />}
      <Figures text={heartText(now, earlier, matches.length)} />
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

/** Two overlapping rings that mark earlier workouts. */
export function EchoIcon() {
  return (
    <View accessible={false} style={styles.echo}>
      <View style={styles.ring} />
      <View style={[styles.ring, { left: 5 }]} />
    </View>
  );
}

/**
 * Earlier workouts like this one: `undefined` while matching, `null` when the
 * history could not be read.
 */
export function useSimilar(
  item: Measured,
  today: Workout[],
  index: Index | null | undefined,
) {
  const read = useCallback(
    (signal: AbortSignal) => matchingWorkouts(item, today, index!, signal),
    [item, today, index],
  );
  const matches = useRead(index ? read : undefined);
  return index === null ? null : matches;
}

/** Heart rate trail, one sentence and the earlier workouts behind a button. */
export function SimilarSection({
  item,
  matches,
}: {
  item: Measured;
  matches: Measured[] | null | undefined;
}) {
  const [all, setAll] = useState(false);
  const plural = noun(item) + (matches?.length === 1 ? "" : "s");
  const title = noun(item)[0].toUpperCase() + noun(item).slice(1) + "s";
  return (
    <View style={s.group}>
      <View>
        <Text accessibilityRole="header" style={styles.heading}>
          {title} like this
        </Text>
        <Text style={s.caption}>{criteria(item)} · past year</Text>
      </View>
      {matches === undefined ? (
        <Text style={s.caption}>Matching earlier {noun(item)}s…</Text>
      ) : matches === null ? (
        <Text style={s.caption}>Workout history unavailable.</Text>
      ) : !matches.length ? (
        <Text style={s.caption}>
          No {noun(item)} like this in the past year yet.
        </Text>
      ) : (
        <>
          <HeartHistory current={item} matches={matches} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: all }}
            onPress={() => setAll(!all)}
            style={({ pressed }) => [s.button, pressed && { opacity: 0.75 }]}
          >
            <Text style={s.buttonText}>
              {all
                ? "Hide " + plural
                : matches.length === 1
                  ? "See the earlier " + plural
                  : `See all ${matches.length} ${plural}`}
            </Text>
            <Chevron expanded={all} color={c.background} />
          </Pressable>
          {all && (
            <View style={{ gap: 12 }}>
              <Text style={s.note}>
                Newest first · workout morning → next morning
              </Text>
              {[...matches]
                .sort((a, b) => b.start - a.start)
                .map((w) => (
                  <EarlierWorkout
                    key={w.id}
                    item={w}
                    cutoff={shiftDay(item.start, 0)}
                  />
                ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: "700", color: c.text },
  // Whole-number sizes and a stroke on device pixels keep both rings round
  // and even. The margin lowers them 1 pt onto the centre of the figures.
  echo: { width: 17, height: 12, marginTop: 2 },
  ring: {
    position: "absolute",
    top: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderColor: c.fitness,
    borderWidth: PixelRatio.roundToNearestPixel(1.4),
  },
  segment: {
    position: "absolute",
    height: 1.5,
    borderRadius: 1,
    backgroundColor: c.tileEdge,
  },
  dot: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginLeft: -3.5,
    backgroundColor: c.steel,
  },
  marker: {
    position: "absolute",
    width: 13,
    height: 13,
    borderRadius: 6.5,
    marginLeft: -6.5,
    borderWidth: 2.5,
    borderColor: c.accentText,
    backgroundColor: c.background,
  },
  value: {
    position: "absolute",
    width: 40,
    textAlign: "center",
    color: c.muted,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  tick: {
    position: "absolute",
    width: 48,
    textAlign: "center",
    color: c.muted,
    fontSize: 11,
    lineHeight: 14,
  },
});
