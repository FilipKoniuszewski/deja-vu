import { dailyCard } from "../dailyCard";
import { Chevron } from "../Chevron";
import { useToday } from "../useToday";
import { useEffect, useLayoutEffect, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useReducedMotion } from "../useReducedMotion";
import { Skeleton } from "../Skeleton";
import { colors as c } from "../colors";
import {
  complete,
  fields,
  localDay,
  makeEntry,
  noteLimit,
  type Entry,
  type Scores,
} from "./morning";
import { readMorning, writeMorning } from "./store";

export function MorningCheckIn({ date }: { date?: number }) {
  const checkIn = useMorningCheckIn(date);
  return (
    <>
      <MorningCard
        entry={checkIn.entry}
        busy={checkIn.busy}
        error={checkIn.error}
        history={checkIn.history}
        onRetry={checkIn.retry}
        onEdit={checkIn.edit}
        onSkip={checkIn.skip}
      />
      {checkIn.sheet}
    </>
  );
}

function Summary({ entry }: { entry: Extract<Entry, { status: "saved" }> }) {
  return (
    <View style={s.summary}>
      {fields.map(([id, label]) => (
        <View key={id} style={s.stat}>
          <Text style={s.small}>{label}</Text>
          <Text
            style={s.value}
            accessibilityLabel={`${entry.scores[id]} out of 5`}
          >
            {entry.scores[id]}
            <Text style={s.denominator}>/5</Text>
          </Text>
        </View>
      ))}
      {!!entry.note && (
        <View style={s.quote}>
          <Text style={s.note}>{entry.note}</Text>
        </View>
      )}
    </View>
  );
}

function SavedCheckIn({
  entry,
  busy,
  edit,
}: {
  entry: Extract<Entry, { status: "saved" }>;
  busy: boolean;
  edit?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const reduced = useReducedMotion();
  const [height] = useState(() => new Animated.Value(0));
  const [measured, setMeasured] = useState(0);
  useLayoutEffect(() => {
    const target = expanded ? measured : 0;
    if (reduced) {
      height.setValue(target);
      return;
    }
    const animation = Animated.timing(height, {
      toValue: target,
      duration: 190,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [expanded, measured, height, reduced]);
  return (
    <View>
      <View style={s.line}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Morning check-in saved"
          accessibilityHint={
            expanded ? "Hide ratings and note" : "Show ratings and note"
          }
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
          style={({ pressed }) => [s.toggle, pressed && { opacity: 0.65 }]}
        >
          <Text style={s.savedTitle}>Morning check-in</Text>
          <Chevron expanded={expanded} />
        </Pressable>
        {edit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit today’s morning check-in"
            disabled={busy}
            onPress={edit}
            style={s.action}
          >
            <Text style={s.link}>Edit</Text>
          </Pressable>
        )}
      </View>
      <Animated.View
        style={{ height, overflow: "hidden" }}
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
        pointerEvents={expanded ? "auto" : "none"}
      >
        {/* Measure at full width independently of the animated clipping height. */}
        <View
          style={s.details}
          onLayout={({ nativeEvent }) =>
            setMeasured(Math.ceil(nativeEvent.layout.height))
          }
        >
          <Summary entry={entry} />
        </View>
      </Animated.View>
    </View>
  );
}

export type MorningCheckInState = ReturnType<typeof useMorningCheckIn>;

/** Reads and edits one day's morning check-in. Render `sheet` once for the editor. */
export function useMorningCheckIn(date?: number) {
  const today = useToday();
  const day = date === undefined ? today : localDay(new Date(date));
  const history = day !== today;
  const [entry, setEntry] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [open, setOpen] = useState(false);
  const [scores, setScores] = useState<Partial<Scores>>({});
  const [note, setNote] = useState("");
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    readMorning(day)
      .then((value) => {
        if (active) setEntry(value);
      })
      .catch(() => {
        if (active)
          setError("Can’t read your check-in. Unlock your phone and retry.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [day, attempt]);

  async function persist(value: Entry | null) {
    setBusy(true);
    try {
      await writeMorning(day, value);
      setEntry(value);
      setOpen(false);
    } catch {
      Alert.alert(
        "Couldn’t update your check-in",
        "Unlock your phone and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function save() {
    const now = new Date();
    if (day !== localDay(now)) {
      Alert.alert("A new day has started", "Reopen the check-in for today.");
      setOpen(false);
      return;
    }
    if (complete(scores))
      void persist(makeEntry(day, scores, note, entry, now));
  }
  function edit() {
    setScores(entry?.status === "saved" ? entry.scores : {});
    setNote(entry?.status === "saved" ? entry.note : "");
    setOpen(true);
  }
  const saved = entry?.status === "saved";
  // Close the editor if this page becomes historical at midnight.
  useEffect(() => {
    if (history) setOpen(false);
  }, [history]);
  const sheet = open && (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!busy) setOpen(false);
      }}
    >
      <KeyboardAvoidingView behavior="padding" style={s.sheet}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <MorningForm
            scores={scores}
            note={note}
            busy={busy}
            saved={saved}
            onScore={(id, n) => setScores((prev) => ({ ...prev, [id]: n }))}
            onNote={setNote}
            onSave={save}
            onCancel={() => setOpen(false)}
            onDelete={() =>
              Alert.alert(
                "Delete today’s check-in?",
                "Your ratings and note will be removed.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => persist(null),
                  },
                ],
              )
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
  return {
    day,
    history,
    entry,
    busy,
    error,
    retry: () => retry(attempt + 1),
    edit,
    skip: () => persist({ status: "skipped" }),
    sheet,
  };
}

/** Daily check-in card: prompt, loading, skipped, read error or saved ratings. */
export function MorningCard({
  entry,
  busy,
  error,
  history,
  onRetry,
  onEdit,
  onSkip,
}: {
  entry: Entry | null;
  busy: boolean;
  error: string;
  /** A past date shows saved entries read-only and hides an empty card. */
  history: boolean;
  onRetry: () => void;
  onEdit: () => void;
  onSkip: () => void;
}) {
  if (history && !entry && !error) return null;
  return (
    <View style={s.card}>
      {entry?.status === "saved" ? (
        <SavedCheckIn
          entry={entry}
          busy={busy}
          edit={history ? undefined : onEdit}
        />
      ) : error ? (
        <Pressable accessibilityRole="button" onPress={onRetry}>
          <Text style={s.small}>{error} Tap to retry.</Text>
        </Pressable>
      ) : entry?.status === "skipped" ? (
        <View style={s.line}>
          <Text style={s.small}>Morning check-in skipped</Text>
          {!history && (
            <Pressable
              disabled={busy}
              onPress={onEdit}
              accessibilityRole="button"
              hitSlop={10}
            >
              <Text style={s.link}>Check in now</Text>
            </Pressable>
          )}
        </View>
      ) : busy ? (
        <View style={s.placeholder}>
          <Skeleton loading variant="line" label="Loading morning check-in">
            {null}
          </Skeleton>
        </View>
      ) : (
        <>
          <Text style={s.value}>How did you wake up?</Text>
          <View style={s.line}>
            <Pressable
              accessibilityRole="button"
              style={s.primary}
              onPress={onEdit}
            >
              <Text style={s.dark}>Check in</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onSkip}
              style={s.action}
            >
              <Text style={s.small}>Skip for today</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});
const shortLabels = {
  energy: "Energy",
  soreness: "Soreness",
  motivation: "Motivation",
  rested: "Rested",
} as const;

/** Today's report waits for this: check in, or skip to see the report. */
export function CheckInPrompt({
  busy,
  onEdit,
  onSkip,
}: {
  busy: boolean;
  onEdit: () => void;
  onSkip: () => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={s.promptTitle}>
          How did you wake up?
        </Text>
        <Text style={s.promptBody}>Your check-in shapes today’s report.</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onEdit}
        style={({ pressed }) => [s.primary, pressed && { opacity: 0.8 }]}
      >
        <Text style={s.dark}>Check in</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onSkip}
        style={s.action}
      >
        <Text style={s.small}>Skip and show the report</Text>
      </Pressable>
    </View>
  );
}

/** One line under today's report: the saved check-in, a skip or a read error. */
export function CheckInLine({ checkIn }: { checkIn: MorningCheckInState }) {
  const { entry, error, busy } = checkIn;
  const label = error
    ? error
    : entry?.status === "saved"
      ? `Your check-in ${time.format(Date.parse(entry.recordedAt))} · Energy ${entry.scores.energy} · Rested ${entry.scores.rested}`
      : "Check-in skipped";
  const action = error
    ? "Retry"
    : entry?.status === "saved"
      ? "Edit"
      : "Check in now";
  return (
    <View style={s.checkInLine}>
      <Text style={[s.small, { flex: 1 }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          error
            ? "Retry reading your check-in"
            : entry?.status === "saved"
              ? "Edit today’s morning check-in"
              : "Check in now"
        }
        disabled={busy}
        hitSlop={10}
        onPress={error ? checkIn.retry : checkIn.edit}
        style={s.inlineAction}
      >
        <Text style={s.link}>{action}</Text>
      </Pressable>
    </View>
  );
}

/** A past morning in the day story: ratings as chips and the note, read-only. */
export function CheckInStory({ checkIn }: { checkIn: MorningCheckInState }) {
  const { entry, error, busy } = checkIn;
  if (error)
    return (
      <Pressable accessibilityRole="button" onPress={checkIn.retry}>
        <Text style={s.small}>{error} Tap to retry.</Text>
      </Pressable>
    );
  if (busy && !entry)
    return (
      <View style={s.placeholder}>
        <Skeleton loading variant="line" label="Loading morning check-in">
          {null}
        </Skeleton>
      </View>
    );
  if (entry?.status !== "saved")
    return (
      <Text style={s.small}>
        {entry?.status === "skipped" ? "Check-in skipped" : "No check-in"}
      </Text>
    );
  return (
    <View style={{ gap: 8 }}>
      <View style={s.chips}>
        {fields.map(([id, label]) => (
          <View
            key={id}
            style={s.chip}
            accessible
            accessibilityLabel={`${label}, ${entry.scores[id]} out of 5`}
          >
            <Text style={s.chipText}>
              {shortLabels[id]}{" "}
              <Text style={s.chipValue}>{entry.scores[id]}</Text>
            </Text>
          </View>
        ))}
      </View>
      {!!entry.note && <Text style={s.storyNote}>“{entry.note}”</Text>}
    </View>
  );
}

/** When a past check-in was saved, and edited if later. */
export function checkInTime(entry: Entry | null) {
  if (entry?.status !== "saved") return undefined;
  const recorded = Date.parse(entry.recordedAt);
  const updated = Date.parse(entry.updatedAt);
  return updated - recorded > 60_000
    ? time.format(recorded) + " · edited " + time.format(updated)
    : time.format(recorded);
}

/** Morning check-in editor shown in a page sheet: four ratings and a note. */
export function MorningForm({
  scores,
  note,
  busy,
  saved,
  onScore,
  onNote,
  onSave,
  onCancel,
  onDelete,
}: {
  scores: Partial<Scores>;
  note: string;
  busy: boolean;
  /** Editing an existing entry changes the save label and offers deletion. */
  saved: boolean;
  onScore: (id: keyof Scores, value: number) => void;
  onNote: (note: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={s.form}>
      <View style={s.line}>
        <Text style={s.tag}>MORNING CHECK-IN</Text>
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          onPress={onCancel}
          style={s.action}
        >
          <Text style={s.link}>Cancel</Text>
        </Pressable>
      </View>
      <Text style={s.title}>How did you wake up?</Text>
      {fields.map(([id, label, low, high]) => (
        <View key={id} style={s.field}>
          <Text style={s.value}>{label}</Text>
          <View style={s.scale}>
            {[1, 2, 3, 4, 5].map((n) => {
              const selected = scores[id] === n;
              return (
                <Pressable
                  key={n}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={label + ", " + n + " out of 5"}
                  onPress={() => onScore(id, n)}
                  style={[s.choice, selected && s.active]}
                >
                  <Text style={selected ? s.dark : s.value}>{n}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={s.line}>
            <Text style={s.small}>{low}</Text>
            <Text style={s.small}>{high}</Text>
          </View>
        </View>
      ))}
      <TextInput
        accessibilityLabel="Optional morning note"
        editable={!busy}
        multiline
        maxLength={noteLimit}
        value={note}
        onChangeText={onNote}
        style={s.input}
        placeholder="Add a note (optional)"
        placeholderTextColor={c.muted}
      />
      <Text style={s.small}>
        Saved only on this device. Choose all four ratings to save.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onSave}
        disabled={busy || !complete(scores)}
        style={[s.primary, (busy || !complete(scores)) && s.disabled]}
      >
        <Text style={s.dark}>
          {busy ? "Saving…" : saved ? "Save changes" : "Save check-in"}
        </Text>
      </Pressable>
      {saved && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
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
  card: { ...dailyCard.card, justifyContent: "center" },
  placeholder: { minHeight: 44, justifyContent: "center" },
  savedTitle: { color: c.text, fontSize: 15, fontWeight: "600", flexShrink: 1 },
  details: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingVertical: 6,
  },
  toggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    gap: 6,
  },
  sheet: { flex: 1, backgroundColor: c.background },
  form: { padding: 22, gap: 18, paddingBottom: 52 },
  tag: {
    color: c.accentText,
    fontWeight: "700",
    fontSize: 11,
    letterSpacing: 1,
  },
  title: { fontSize: 23, fontWeight: "700", color: c.text },
  value: { color: c.text, fontSize: 16, fontWeight: "600" },
  dark: { color: c.background, fontWeight: "700", fontSize: 16 },
  small: { fontSize: 13, color: c.muted },
  link: { fontWeight: "600", color: c.accentText },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap",
  },
  summary: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, rowGap: 8 },
  stat: { width: "47%", gap: 2 },
  denominator: { color: c.muted, fontSize: 13, fontWeight: "400" },
  quote: {
    width: "100%",
    marginTop: 4,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: c.easier,
  },
  note: { color: c.text, lineHeight: 20 },
  field: { gap: 7 },
  scale: { flexDirection: "row", gap: 7 },
  choice: {
    flex: 1,
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: c.panel,
    borderRadius: 13,
  },
  active: { backgroundColor: c.accent },
  input: {
    minHeight: 70,
    color: c.text,
    backgroundColor: c.panel,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    textAlignVertical: "top",
  },
  primary: {
    backgroundColor: c.accent,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 24,
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  disabled: { opacity: 0.45 },
  promptTitle: { fontSize: 21, fontWeight: "700", color: c.text },
  promptBody: { fontSize: 16, lineHeight: 23, color: c.text },
  checkInLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 32,
  },
  inlineAction: { minHeight: 32, justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    backgroundColor: c.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { color: c.muted, fontSize: 13 },
  chipValue: { color: c.text, fontWeight: "700" },
  storyNote: { color: c.easier, fontSize: 15, lineHeight: 21 },
});
