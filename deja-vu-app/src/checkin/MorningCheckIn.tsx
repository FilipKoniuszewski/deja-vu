import { useEffect, useState } from "react";
import {
  Alert,
  AppState,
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

function useToday() {
  const [day, setDay] = useState(() => localDay(new Date()));
  useEffect(() => {
    const refresh = () => setDay(localDay(new Date()));
    const timer = setInterval(refresh, 30000);
    const sub = AppState.addEventListener("change", refresh);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return day;
}

export function MorningCheckIn({ date }: { date?: number }) {
  const today = useToday();
  const day = date === undefined ? today : localDay(new Date(date));
  if (date !== undefined && day === today) return null;
  return <Card key={day} day={day} history={date !== undefined} />;
}

function Summary({ entry }: { entry: Extract<Entry, { status: "saved" }> }) {
  return (
    <View style={s.summary}>
      {fields.map(([id, label]) => (
        <View key={id} style={s.stat}>
          <Text style={s.small}>{label}</Text>
          <Text style={s.value}>{entry.scores[id]} / 5</Text>
        </View>
      ))}
      {!!entry.note && <Text style={s.note}>{entry.note}</Text>}
    </View>
  );
}

function Card({ day, history }: { day: string; history: boolean }) {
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
  if (history && !entry && !error) return null;
  return (
    <View style={history ? s.history : s.card}>
      <View style={s.line}>
        <Text style={[s.tag, history && s.historyTag]}>
          {history ? "MORNING CHECK-IN" : "TODAY  /  MORNING CHECK-IN"}
        </Text>
        {saved && !history && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={edit}
            hitSlop={10}
          >
            <Text style={s.link}>Edit</Text>
          </Pressable>
        )}
      </View>
      {error ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => retry(attempt + 1)}
        >
          <Text style={s.small}>{error} Tap to retry.</Text>
        </Pressable>
      ) : saved ? (
        <Summary entry={entry} />
      ) : entry?.status === "skipped" ? (
        <View style={s.line}>
          <Text style={s.small}>Skipped</Text>
          {!history && (
            <Pressable
              disabled={busy}
              onPress={edit}
              accessibilityRole="button"
              hitSlop={10}
            >
              <Text style={s.link}>Check in now</Text>
            </Pressable>
          )}
        </View>
      ) : (
        !busy && (
          <>
            <Text style={s.title}>How did you wake up?</Text>
            <View style={s.line}>
              <Pressable
                accessibilityRole="button"
                style={s.primary}
                onPress={edit}
              >
                <Text style={s.dark}>Check in</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => persist({ status: "skipped" })}
                style={s.action}
              >
                <Text style={s.small}>Skip for today</Text>
              </Pressable>
            </View>
          </>
        )
      )}
      {open && (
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
              contentContainerStyle={s.form}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
            >
              <View style={s.line}>
                <Text style={s.tag}>MORNING CHECK-IN</Text>
                <Pressable
                  disabled={busy}
                  accessibilityRole="button"
                  onPress={() => setOpen(false)}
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
                          onPress={() =>
                            setScores((prev) => ({ ...prev, [id]: n }))
                          }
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
                onChangeText={setNote}
                style={s.input}
                placeholder="Add a note (optional)"
                placeholderTextColor={c.muted}
              />
              <Text style={s.small}>
                Saved only on this device. Choose all four ratings to save.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={save}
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
                  onPress={() =>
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
                >
                  <Text style={s.link}>Delete check-in</Text>
                </Pressable>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: c.panel, borderRadius: 22, padding: 18, gap: 12 },
  history: {
    backgroundColor: c.background,
    borderLeftColor: c.easier,
    borderLeftWidth: 2,
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
    gap: 10,
  },
  historyTag: { color: c.easier },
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
  summary: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { width: "47%", gap: 3 },
  note: { width: "100%", color: c.text, lineHeight: 20 },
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
  action: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  disabled: { opacity: 0.45 },
});
