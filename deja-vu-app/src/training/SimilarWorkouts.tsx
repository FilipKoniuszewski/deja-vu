import { useState, useCallback } from "react";
import { PixelRatio, Pressable, Text, View, StyleSheet } from "react-native";
import { colors as c } from "../colors";
import { dailyCard } from "../dailyCard";
import { StoryStep } from "../StoryStep";
import { Chevron } from "../Chevron";
import { shiftDay } from "../health/dayNavigation";
import {
  clock,
  workoutDistance,
  workoutDuration,
} from "../health/formatWorkout";
import { feedbackText } from "../health/dayText";
import { heartText, noun, withHeart, type Rated } from "./heartText";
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
  return method === "duration"
    ? "Similar duration"
    : "Similar duration and " + method;
}

function countText(w: Workout, count: number) {
  return count + " " + noun(w) + (count === 1 ? "" : "s") + " like this";
}

const tick = new Intl.DateTimeFormat("en-GB", { month: "short" });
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
                  {now ? "This" : tick.format(w.start)}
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
    return <Text style={s.caption}>{criteria(current)}</Text>;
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
  const [all, setAll] = useState(false);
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
  const plural = noun(item) + (matches.length === 1 ? "" : "s");
  const newest = [...matches].sort((a, b) => b.start - a.start);
  const close = () => {
    setOpen(false);
    setAll(false);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Compare earlier sessions"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.divider, pressed && { opacity: 0.65 }]}
      >
        <View style={styles.head}>
          <View accessible={false} style={styles.echo}>
            <View style={styles.ring} />
            <View style={[styles.ring, { left: 5 }]} />
          </View>
          <Text style={[s.strong, { flex: 1, fontSize: 14 }]}>{title}</Text>
          <Text style={s.link}>Compare</Text>
        </View>
      </Pressable>
      {open && (
        <Sheet title="Similar workouts" close={close}>
          <View style={dailyCard.report}>
            <View style={{ gap: 5 }}>
              <Text style={dailyCard.kicker}>DÉJÀ VU · PAST YEAR</Text>
              <Text style={dailyCard.title}>{title}</Text>
              <Text style={s.note}>{criteria(item)}</Text>
            </View>
            <View>
              <StoryStep
                color={c.accentText}
                label="This workout"
                detail={date.format(item.start)}
              >
                <Text style={s.strong}>{description(item)}</Text>
              </StoryStep>
              <StoryStep color={c.fitness} label="Average heart rate" last>
                <HeartHistory current={item} matches={matches} />
              </StoryStep>
            </View>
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
                {newest.map((w) => (
                  <EarlierWorkout
                    key={w.id}
                    item={w}
                    cutoff={shiftDay(item.start, 0)}
                  />
                ))}
              </View>
            )}
          </View>
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 26 },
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
