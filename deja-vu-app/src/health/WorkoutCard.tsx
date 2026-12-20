import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Face,
  faces,
  useCheckIn,
  WorkoutFeedback,
  type CheckIn,
} from "../checkin/WorkoutCheckIn";
import {
  satisfactions,
  type Feedback,
  type Satisfaction,
} from "../checkin/workout";
import { Chevron } from "../Chevron";
import { colors as c } from "../colors";
import { noun } from "../training/heartText";
import { positive } from "../training/match";
import type { Index } from "../training/readTraining";
import { Sheet, date } from "../training/shared";
import {
  EchoIcon,
  SimilarSection,
  useSimilar,
} from "../training/SimilarWorkouts";
import {
  clock,
  workoutDistance,
  workoutDuration,
  workoutPace,
} from "./formatWorkout";
import { useHeartZones, ZoneSection } from "./WorkoutHeart";
import type { Session } from "./workouts";
import { ZoneBar } from "./ZoneDistribution";

type Summary = Pick<
  Session,
  | "id"
  | "sport"
  | "activity"
  | "start"
  | "seconds"
  | "meters"
  | "cycling"
  | "watts"
  | "averageHR"
  | "maximumHR"
>;
type Metric = { value: string; unit: string; label: string };

/** Distance, then power for rides or pace for runs, walks and swims. */
function effortMetrics(w: Summary): Metric[] {
  const distance = positive(w.meters) ? workoutDistance(w.meters) : null;
  const pace = w.cycling ? null : workoutPace(w);
  const metrics: Metric[] = [];
  if (distance) {
    const [value, unit] = distance.split(" ");
    metrics.push({ value, unit, label: "Distance" });
  }
  if (w.cycling && positive(w.watts))
    metrics.push({ value: String(w.watts), unit: "W", label: "Avg power" });
  if (pace)
    metrics.push(
      // The longer swim unit reads better under the number.
      pace.per === "/km"
        ? { value: pace.value, unit: pace.per, label: "Pace" }
        : { value: pace.value, unit: "", label: "Pace " + pace.per },
    );
  return metrics;
}

const label = (w: Pick<Session, "activity" | "start">) =>
  w.activity + " " + clock.format(w.start);

/** One row: the question and Skip, then three faces that open the check-in. */
function QuickRating({
  session,
  busy,
  onRate,
  onSkip,
}: {
  session: Summary;
  busy: boolean;
  onRate: (preset: Satisfaction) => void;
  onSkip: () => void;
}) {
  return (
    <View style={s.prompt}>
      <View style={s.question}>
        <Text style={s.promptText}>How did it feel?</Text>
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={"Skip check-in for " + label(session)}
          hitSlop={10}
          onPress={onSkip}
          style={{ alignSelf: "flex-start" }}
        >
          <Text style={s.skip}>Skip</Text>
        </Pressable>
      </View>
      {satisfactions.map((option) => (
        <Pressable
          key={option}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`${option} with ${label(session)}`}
          accessibilityHint="Opens the post-workout check-in"
          onPress={() => onRate(option)}
          style={({ pressed }) => [s.face, pressed && { opacity: 0.6 }]}
        >
          <Face rating={option} size={22} />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * A workout on Daily: what was done, time in zones, the rating and how many
 * earlier workouts match. Everything else is one tap away in the workout sheet.
 */
export function WorkoutSummary({
  session,
  totals,
  entry,
  similar,
  busy,
  inset,
  onOpen,
  onRate,
  onSkip,
}: {
  session: Summary;
  totals: readonly number[] | undefined;
  /** `undefined` while loading or unreadable, `null` before a check-in. */
  entry: Feedback | null | undefined;
  /** Count of earlier matches, `undefined` while matching, `null` when unavailable. */
  similar: number | null | undefined;
  busy: boolean;
  /** Inside the earlier-day card, workouts step up to the panel color. */
  inset?: boolean;
  onOpen: () => void;
  onRate: (preset: Satisfaction) => void;
  onSkip: () => void;
}) {
  const rating = entry?.status === "saved" && "version" in entry ? entry : null;
  const metrics = [
    ...effortMetrics(session),
    positive(session.averageHR)
      ? { value: String(session.averageHR), unit: "bpm", label: "Avg HR" }
      : { value: "—", unit: "", label: "Avg HR" },
  ];
  const kind = noun(session);
  return (
    <View style={[s.card, inset && { backgroundColor: c.panel }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the workout"
        onPress={onOpen}
        style={({ pressed }) => [s.summary, pressed && { opacity: 0.7 }]}
      >
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{session.activity}</Text>
            <Text style={s.note}>
              {clock.format(session.start)} · {workoutDuration(session.seconds)}
            </Text>
          </View>
          {rating && (
            <View style={s.badge}>
              <Face rating={rating.satisfaction} size={18} />
              <Text
                style={[
                  s.badgeText,
                  { color: faces[rating.satisfaction].color },
                ]}
              >
                {rating.satisfaction}
              </Text>
            </View>
          )}
        </View>
        <View style={s.metrics}>
          {metrics.map((m) => (
            <View key={m.label} style={s.metric}>
              <Text
                numberOfLines={1}
                style={[s.value, m.value === "—" && { color: c.steel }]}
              >
                {m.value}
                {!!m.unit && <Text style={s.unit}> {m.unit}</Text>}
              </Text>
              <Text style={s.caption}>{m.label}</Text>
            </View>
          ))}
        </View>
        <ZoneBar totals={totals} />
      </Pressable>
      {entry === null && (
        <QuickRating
          session={session}
          busy={busy}
          onRate={onRate}
          onSkip={onSkip}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the workout"
        onPress={onOpen}
        style={({ pressed }) => [s.footer, pressed && { opacity: 0.7 }]}
      >
        {similar ? (
          <>
            <EchoIcon />
            <Text style={[s.similar, { flex: 1 }]}>
              {similar} {kind}
              {similar === 1 ? "" : "s"} like this
            </Text>
          </>
        ) : (
          <Text style={[s.note, { flex: 1 }]}>
            {similar === undefined
              ? `Matching earlier ${kind}s…`
              : similar === null
                ? "Workout history unavailable"
                : `No similar ${kind}s yet`}
          </Text>
        )}
        <Text style={s.note}>Details</Text>
        <Chevron direction="right" color={c.steel} />
      </Pressable>
    </View>
  );
}

type Tile = { value: string; unit: string; label: string };

/** Everything about one workout: figures, check-in, similar workouts, zones. */
function WorkoutSheet({
  session,
  checkIn,
  matches,
  close,
}: {
  session: Session;
  checkIn: CheckIn;
  matches: ReturnType<typeof useSimilar>;
  close: () => void;
}) {
  const heart = useHeartZones(session);
  const average = session.averageHR ?? heart.series?.average ?? null;
  const maximum = session.maximumHR ?? heart.series?.maximum ?? null;
  const bpm = (v: number | null): Pick<Tile, "value" | "unit"> =>
    positive(v) ? { value: String(v), unit: "bpm" } : { value: "—", unit: "" };
  const tiles: Tile[] = [
    ...effortMetrics(session).map((m) => ({
      ...m,
      label: m.label.toUpperCase(),
    })),
    ...(session.cycling && !positive(session.watts)
      ? [{ value: "—", unit: "", label: "AVG POWER" }]
      : []),
    { ...bpm(average), label: "AVERAGE HR" },
    { ...bpm(maximum), label: "MAXIMUM HR" },
  ];
  return (
    <Sheet title={session.activity} close={close}>
      <Text style={[s.note, { marginTop: -8 }]}>
        {date.format(session.start)} · {clock.format(session.start)} ·{" "}
        {workoutDuration(session.seconds)}
      </Text>
      <View style={s.tiles}>
        {tiles.map((tile) => (
          <View key={tile.label} style={s.tile}>
            <Text style={s.tag}>{tile.label}</Text>
            <Text style={[s.number, tile.value === "—" && { color: c.steel }]}>
              {tile.value}
              {!!tile.unit && <Text style={s.tileUnit}> {tile.unit}</Text>}
            </Text>
          </View>
        ))}
      </View>
      <View style={s.section}>
        <Text accessibilityRole="header" style={s.heading}>
          How it felt
        </Text>
        <WorkoutFeedback
          plain
          session={session}
          entry={checkIn.entry}
          busy={checkIn.busy}
          error={checkIn.error}
          onRetry={checkIn.retry}
          onEdit={checkIn.edit}
          onSkip={checkIn.skip}
        />
      </View>
      <View style={s.section}>
        <SimilarSection item={session} matches={matches} />
      </View>
      <View style={[s.section, { gap: 16 }]}>
        <ZoneSection session={session} {...heart} />
      </View>
      {checkIn.form}
    </Sheet>
  );
}

/** The workout card on Daily and its sheet, sharing one check-in. */
export function WorkoutCard({
  session,
  today,
  index,
  totals,
  inset,
}: {
  session: Session;
  /** Workouts of the same day, which matching leaves out. */
  today: Session[];
  index: Index | null | undefined;
  totals: readonly number[] | undefined;
  inset?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const checkIn = useCheckIn(session);
  const matches = useSimilar(session, today, index);
  return (
    <>
      <WorkoutSummary
        session={session}
        totals={totals}
        entry={checkIn.error ? undefined : checkIn.entry}
        similar={matches && matches.length}
        busy={checkIn.busy}
        inset={inset}
        onOpen={() => setOpen(true)}
        onRate={checkIn.edit}
        onSkip={checkIn.skip}
      />
      {/* iOS presents a second sheet only from inside the first one. */}
      {open ? (
        <WorkoutSheet
          session={session}
          checkIn={checkIn}
          matches={matches}
          close={() => setOpen(false)}
        />
      ) : (
        checkIn.form
      )}
    </>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: c.background,
    borderRadius: 14,
    overflow: "hidden",
  },
  summary: { padding: 14, paddingBottom: 12, gap: 10 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  title: { color: c.text, fontSize: 17, fontWeight: "700" },
  note: { color: c.muted, fontSize: 13, lineHeight: 19 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6 },
  badgeText: { fontSize: 14, fontWeight: "700" },
  metrics: { flexDirection: "row", gap: 10 },
  metric: { flex: 1, gap: 1 },
  value: {
    color: c.text,
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  unit: { color: c.muted, fontSize: 12, fontWeight: "600" },
  caption: { color: c.muted, fontSize: 12 },
  prompt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tileEdge,
  },
  question: { flex: 1, gap: 2 },
  promptText: { color: c.text, fontSize: 15, fontWeight: "600" },
  skip: { color: c.muted, fontSize: 13, lineHeight: 18 },
  face: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.tileEdge,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    marginHorizontal: 14,
    marginBottom: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tileEdge,
  },
  similar: { color: c.fitness, fontSize: 14, fontWeight: "600" },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  tag: { color: c.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  number: {
    color: c.text,
    fontSize: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  tileUnit: { color: c.muted, fontSize: 13, fontWeight: "600" },
  section: { gap: 10, marginTop: 6 },
  heading: { fontSize: 18, fontWeight: "700", color: c.text },
});
