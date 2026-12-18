import { Skeleton } from "../Skeleton";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors as c } from "../colors";
import type { Session } from "../health/workouts";
import { readFeedback, writeFeedback } from "./store";
import {
  satisfactions,
  difficulties,
  makeFeedback,
  workoutNoteLimit,
  type Satisfaction,
  type Difficulty,
  type Feedback,
} from "./workout";

const faces = {
  Disappointed: {
    icon: require("../../assets/icons/disappointed.png"),
    color: c.worsened,
  },
  Neutral: {
    icon: require("../../assets/icons/neutral.png"),
    color: c.unchanged,
  },
  Satisfied: {
    icon: require("../../assets/icons/satisfied.png"),
    color: c.improved,
  },
};
const effortColors: Record<Difficulty, string> = {
  "Easier than expected": c.easier,
  "As expected": c.unchanged,
  "Harder than expected": c.accentText,
};
function Face({ rating, size = 26 }: { rating: Satisfaction; size?: number }) {
  const face = faces[rating];
  return (
    <Image
      accessible={false}
      source={face.icon}
      style={{ width: size, height: size, tintColor: face.color }}
    />
  );
}

const timestamp = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function WorkoutNote({ note }: { note: string }) {
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={s.noteBlock}>
      <Text
        style={s.note}
        numberOfLines={long && !expanded ? 2 : undefined}
        onTextLayout={(event) => {
          if (event.nativeEvent.lines.length > 2) setLong(true);
        }}
      >
        {note}
      </Text>
      {long && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          hitSlop={6}
          onPress={() => setExpanded(!expanded)}
          style={s.noteToggle}
        >
          <Text style={s.noteLink}>{expanded ? "Show less" : "Read more"}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function WorkoutCheckIn({ session }: { session: Session }) {
  const [entry, setEntry] = useState<Feedback | null>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [open, setOpen] = useState(false);
  const [satisfaction, rate] = useState<Satisfaction | null>(null);
  const [difficulty, choose] = useState<Difficulty | null>(null);
  const [note, setNote] = useState("");
  const id = session.id;
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError(false);
    readFeedback(id)
      .then((value) => {
        if (active) setEntry(value);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  async function save(next: Feedback | null) {
    setBusy(true);
    try {
      await writeFeedback(id, next);
      setEntry(next);
      setOpen(false);
    } catch {
      Alert.alert(
        "Couldn’t update your feedback",
        "Unlock your phone and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const saved = entry?.status === "saved";
  const rating = saved && "version" in entry ? entry : null;
  const legacy = saved && "feeling" in entry ? entry : rating?.legacy;
  function edit() {
    rate(rating?.satisfaction ?? null);
    choose(rating?.difficulty ?? null);
    setNote(saved ? entry.note : "");
    setOpen(true);
  }
  return (
    <>
      <WorkoutFeedback
        session={session}
        entry={entry}
        busy={busy}
        error={error}
        onRetry={() => retry(attempt + 1)}
        onEdit={edit}
        onSkip={() => save({ status: "skipped" })}
      />
      {open && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <KeyboardAvoidingView style={s.sheet} behavior="padding">
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
            >
              <WorkoutForm
                session={session}
                legacy={legacy}
                satisfaction={satisfaction}
                difficulty={difficulty}
                note={note}
                busy={busy}
                saved={saved}
                rated={!!rating}
                onSatisfaction={rate}
                onDifficulty={choose}
                onNote={setNote}
                onCancel={() => setOpen(false)}
                onSave={() =>
                  satisfaction &&
                  difficulty &&
                  save(
                    makeFeedback(
                      satisfaction,
                      difficulty,
                      note,
                      entry ?? null,
                      new Date(),
                    ),
                  )
                }
                onDelete={() =>
                  Alert.alert(
                    "Delete this check-in?",
                    legacy
                      ? "This also removes the earlier response and its note. Your workout in Apple Health will stay unchanged."
                      : "Your workout in Apple Health will stay unchanged.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Delete",
                        style: "destructive",
                        onPress: () => save(null),
                      },
                    ],
                  )
                }
              />
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </>
  );
}

type Workout = Pick<Session, "activity" | "start">;

/** Feedback row under a workout: prompt, skipped, saved ratings and note. */
export function WorkoutFeedback({
  session,
  entry,
  busy,
  error,
  onRetry,
  onEdit,
  onSkip,
}: {
  session: Workout;
  /** `undefined` while loading, `null` when no feedback was saved. */
  entry: Feedback | null | undefined;
  busy: boolean;
  error: boolean;
  onRetry: () => void;
  onEdit: () => void;
  onSkip: () => void;
}) {
  if (error)
    return (
      <Pressable style={s.action} accessibilityRole="button" onPress={onRetry}>
        <Text style={s.link}>Couldn’t read feedback. Tap to retry.</Text>
      </Pressable>
    );
  if (entry === undefined)
    return (
      <View style={[s.wrap, { minHeight: 44, justifyContent: "center" }]}>
        <Skeleton loading variant="line" label="Loading workout feedback">
          {null}
        </Skeleton>
      </View>
    );
  const saved = entry?.status === "saved";
  const rating = saved && "version" in entry ? entry : null;
  const legacy = saved && "feeling" in entry ? entry : rating?.legacy;
  return (
    <View style={rating ? s.ratedWrap : s.wrap}>
      {rating ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          accessibilityLabel={`Edit ${session.activity} feedback, ${rating.satisfaction}, ${rating.difficulty}`}
          onPress={onEdit}
          style={({ pressed }) => [s.tile, pressed && { opacity: 0.76 }]}
        >
          <View style={s.tileContent}>
            <View style={s.ratingLine}>
              <Face rating={rating.satisfaction} size={21} />
              <Text
                style={[
                  s.ratingText,
                  { color: faces[rating.satisfaction].color },
                ]}
              >
                {rating.satisfaction}
              </Text>
            </View>
            <View style={s.ratingLine}>
              <Text
                accessible={false}
                style={[s.arrow, { color: effortColors[rating.difficulty] }]}
              >
                {rating.difficulty === "As expected"
                  ? "→"
                  : rating.difficulty === "Easier than expected"
                    ? "↘"
                    : "↗"}
              </Text>
              <Text
                style={[
                  s.difficulty,
                  { color: effortColors[rating.difficulty] },
                ]}
              >
                {rating.difficulty}
              </Text>
            </View>
          </View>
          <Image
            accessible={false}
            source={require("../../assets/icons/edit.png")}
            style={s.pencil}
          />
        </Pressable>
      ) : (
        <View style={s.row}>
          {legacy ? (
            <Text style={s.muted}>Felt {legacy.feeling.toLowerCase()}</Text>
          ) : (
            entry && <Text style={s.muted}>Skipped</Text>
          )}
          <Pressable
            disabled={busy}
            style={s.action}
            accessibilityRole="button"
            accessibilityLabel={
              "Post-workout check-in for " +
              session.activity +
              " " +
              timestamp.format(session.start)
            }
            onPress={onEdit}
          >
            <Text style={s.link}>
              {saved
                ? "Add ratings"
                : entry
                  ? "Check in now"
                  : "Post-workout check-in"}
            </Text>
          </Pressable>
          {!entry && (
            <Pressable
              disabled={busy}
              style={s.action}
              accessibilityRole="button"
              accessibilityLabel={
                "Skip check-in for " +
                session.activity +
                " " +
                timestamp.format(session.start)
              }
              onPress={onSkip}
            >
              <Text style={s.muted}>Skip</Text>
            </Pressable>
          )}
        </View>
      )}
      {saved && !!entry.note && (
        <WorkoutNote key={entry.updatedAt} note={entry.note} />
      )}
    </View>
  );
}

/** Post-workout editor shown in a page sheet: satisfaction, difficulty, note. */
export function WorkoutForm({
  session,
  legacy,
  satisfaction,
  difficulty,
  note,
  busy,
  saved,
  rated,
  onSatisfaction,
  onDifficulty,
  onNote,
  onCancel,
  onSave,
  onDelete,
}: {
  session: Workout;
  /** An earlier single-question response, kept alongside new ratings. */
  legacy?: { feeling: string; note: string };
  satisfaction: Satisfaction | null;
  difficulty: Difficulty | null;
  note: string;
  busy: boolean;
  /** Any saved feedback, including a legacy response, can be deleted. */
  saved: boolean;
  /** Existing ratings change the save label. */
  rated: boolean;
  onSatisfaction: (value: Satisfaction) => void;
  onDifficulty: (value: Difficulty) => void;
  onNote: (note: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const disabled = busy || !satisfaction || !difficulty;
  return (
    <View style={s.form}>
      <View style={s.row}>
        <Text style={s.link}>POST-WORKOUT</Text>
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          style={s.action}
          onPress={onCancel}
        >
          <Text style={s.body}>Cancel</Text>
        </Pressable>
      </View>
      <Text style={s.muted}>
        {session.activity} · {timestamp.format(session.start)}
      </Text>
      {legacy && (
        <Text style={s.muted}>
          Earlier check-in · Felt {legacy.feeling.toLowerCase()}
          {legacy.note && legacy.note !== note ? " · " + legacy.note : ""}
        </Text>
      )}
      <Text accessibilityRole="header" style={s.title}>
        How satisfied were you with this workout?
      </Text>
      <View style={s.faces}>
        {satisfactions.map((option) => {
          const selected = satisfaction === option;
          return (
            <Pressable
              key={option}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={"Satisfaction, " + option}
              accessibilityState={{ selected }}
              onPress={() => onSatisfaction(option)}
              style={[
                s.choice,
                s.face,
                selected && { borderColor: faces[option].color },
              ]}
            >
              <Face rating={option} />
              <Text
                style={[s.caption, selected && { color: faces[option].color }]}
              >
                {option}
              </Text>
              {selected && (
                <Text style={[s.tick, { color: faces[option].color }]}>✓</Text>
              )}
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityRole="header" style={s.title}>
        How hard did it feel compared to what you expected?
      </Text>
      <View style={s.options}>
        {difficulties.map((option) => {
          const selected = option === difficulty;
          const color = effortColors[option];
          return (
            <Pressable
              key={option}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onDifficulty(option)}
              accessibilityLabel={"Difficulty, " + option}
              style={[s.choice, s.option, selected && { borderColor: color }]}
            >
              <View style={s.indicator}>
                <View style={[s.dot, { backgroundColor: color }]} />
                <Text style={[s.body, { flexShrink: 1 }]}>{option}</Text>
              </View>
              {selected && <Text style={[s.body, { color }]}>✓</Text>}
            </Pressable>
          );
        })}
      </View>
      <TextInput
        accessibilityLabel="Optional workout note"
        editable={!busy}
        multiline
        maxLength={workoutNoteLimit}
        value={note}
        onChangeText={onNote}
        style={s.input}
        placeholder="Add a note (optional)"
        placeholderTextColor={c.muted}
      />
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onSave}
        style={[s.choice, s.active, disabled && { opacity: 0.45 }]}
      >
        <Text style={s.dark}>
          {busy ? "Saving…" : rated ? "Save changes" : "Save check-in"}
        </Text>
      </Pressable>
      {saved && (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          style={s.action}
          onPress={onDelete}
        >
          <Text style={s.link}>Delete check-in</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  ratedWrap: { marginTop: 9, gap: 11 },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    backgroundColor: c.panel,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: c.tileEdge,
  },
  tileContent: { flex: 1, gap: 5 },
  ratingLine: { flexDirection: "row", alignItems: "center", gap: 9 },
  ratingText: { fontSize: 16, fontWeight: "700", flexShrink: 1 },
  difficulty: { fontSize: 14, fontWeight: "500", flexShrink: 1 },
  arrow: { fontSize: 17, width: 21, textAlign: "center" },
  pencil: { height: 17, width: 17, tintColor: c.muted },
  noteBlock: { gap: 2, paddingHorizontal: 2 },
  note: { fontSize: 14, lineHeight: 20, color: c.muted },
  noteToggle: {
    alignSelf: "flex-start",
    minHeight: 32,
    justifyContent: "center",
  },
  noteLink: {
    color: c.accentText,
    fontWeight: "600",
    fontSize: 13,
  },
  wrap: { borderTopColor: c.divider, borderTopWidth: 1, marginTop: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  sheet: { flex: 1, backgroundColor: c.background },
  form: { padding: 22, gap: 16, paddingBottom: 52 },
  faces: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  face: {
    flexGrow: 1,
    flexBasis: 91,
    paddingHorizontal: 3,
    borderWidth: 1,
    borderColor: "transparent",
    gap: 8,
  },
  caption: {
    fontSize: 13,
    fontWeight: "600",
    color: c.text,
    textAlign: "center",
  },
  tick: { position: "absolute", top: 5, right: 6, fontWeight: "700" },
  options: { gap: 8 },
  option: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "transparent",
    paddingHorizontal: 18,
  },
  indicator: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    flexShrink: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  choice: {
    minHeight: 49,
    padding: 12,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: c.panel,
  },
  active: { backgroundColor: c.accent },
  dark: { color: c.background, fontWeight: "700", fontSize: 16 },
  title: { fontSize: 19, fontWeight: "700", color: c.text },
  body: { color: c.text, fontWeight: "600", fontSize: 15 },
  link: { fontSize: 14, color: c.accentText, fontWeight: "600" },
  muted: { fontSize: 14, color: c.muted, lineHeight: 20 },
  input: {
    backgroundColor: c.panel,
    padding: 14,
    minHeight: 86,
    color: c.text,
    fontSize: 16,
    borderRadius: 14,
    textAlignVertical: "top",
  },
});
