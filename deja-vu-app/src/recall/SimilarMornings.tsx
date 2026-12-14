import { WorkoutHeart } from "../health/WorkoutHeart";
import { OutcomePanel, OutcomeDetail } from "./OutcomePanel";
import { outcomes, type DailyReading, type Horizon } from "./outcomes";
import type { Session } from "../health/workouts";
import {
  clock,
  workoutDetails,
  workoutDuration,
} from "../health/formatWorkout";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  Modal,
  Pressable,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors as c } from "../colors";
import {
  compareMornings,
  historyDays,
  hrvLimit,
  sleepLimit,
  type Morning,
} from "./compare";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
const duration = (m: number) => Math.floor(m / 60) + " h " + (m % 60) + " min";
type Result = NonNullable<ReturnType<typeof compareMornings>>;

type WorkoutCache = Map<number, Promise<Session[]>>;

// Only mounted results ask for workouts. No outcomes enter the ranking.
function MatchedWorkouts({
  date,
  cache,
}: {
  date: number;
  cache: WorkoutCache;
}) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    let pending = cache.get(date);
    if (!pending) {
      pending = import("../health/readHealth").then(({ readMatchedWorkouts }) =>
        readMatchedWorkouts(date),
      );
      cache.set(date, pending);
    }
    pending
      .then((items) => {
        if (active) setSessions(items);
      })
      .catch(() => {
        if (cache.get(date) === pending) cache.delete(date);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [date, cache, attempt]);
  if (failed)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => retry(attempt + 1)}
        style={s.session}
      >
        <Text style={s.note}>Workouts unavailable. Tap to retry.</Text>
      </Pressable>
    );
  if (!sessions) return <Text style={s.note}>Loading workouts…</Text>;
  if (!sessions.length) return <Text style={s.note}>No workouts found</Text>;
  return (
    <>
      {sessions.map((item) => (
        <View key={item.id} style={s.session}>
          <View style={s.line}>
            <Text style={s.link}>
              {clock.format(item.start)} · {item.activity}
            </Text>
            <Text style={s.link}>{workoutDuration(item.seconds)}</Text>
          </View>
          <Text style={s.note}>{workoutDetails(item)}</Text>
          <WorkoutHeart session={item} />
        </View>
      ))}
    </>
  );
}

export function SimilarMornings({
  day,
}: {
  day: Morning & { refreshedAt: Date };
}) {
  const cache = useRef<WorkoutCache>(new Map());
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<DailyReading[]>([]);
  const [horizon, setHorizon] = useState<Horizon>(1);
  const [showOutcomes, setShowOutcomes] = useState(false);
  const [rates, setRates] = useState<"idle" | "loading" | "ready" | "failed">(
    "idle",
  );
  const report = useMemo(
    () =>
      showOutcomes && result
        ? outcomes(result.matches, history, day.date, horizon)
        : null,
    [showOutcomes, result, history, day.date, horizon],
  );
  async function loadRates() {
    if (!result?.matches.length || rates === "loading" || rates === "ready")
      return;
    setRates("loading");
    try {
      const { readRestingHistory } = await import("../health/readHealth");
      const values = await readRestingHistory(
        Math.min(...result.matches.map((m) => m.date)),
        day.date,
      );
      setHistory((prev) =>
        prev.map((row) => ({ ...row, resting: values.get(row.date) ?? null })),
      );
      setRates("ready");
    } catch {
      setRates("failed");
    }
  }
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  if (day.partial || !day.hrv || !day.minutes)
    return (
      <Text style={s.note}>
        {day.partial
          ? "Refresh after 6 am to compare mornings."
          : "Matching needs sleep and overnight HRV."}
      </Text>
    );
  async function search() {
    setOpen(true);
    if (result || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { readEarlierMornings } = await import("../health/readHealth");
      const cutoff = new Date(day.date);
      cutoff.setHours(12);
      const history = await readEarlierMornings(
        day.date,
        historyDays,
        new Date(Math.min(+day.refreshedAt, +cutoff)),
      );
      setResult(compareMornings(day, history));
      setHistory(
        history.map(({ date, hrv }) => ({ date, hrv, resting: null })),
      );
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Pressable accessibilityRole="button" onPress={search} style={s.button}>
        <Text style={s.link}>Find similar mornings →</Text>
        <Text style={s.note}>Previous {historyDays} days · On device</Text>
      </Pressable>
      {open && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setOpen(false)}
        >
          <View style={s.sheet}>
            <View style={s.top}>
              <View style={s.line}>
                <Text style={s.tag}>DÉJÀ VU / ON DEVICE</Text>
                <Pressable
                  accessibilityRole="button"
                  style={s.done}
                  onPress={() => setOpen(false)}
                >
                  <Text style={s.link}>Done</Text>
                </Pressable>
              </View>
            </View>
            <FlatList
              data={result?.matches ?? []}
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={3}
              keyExtractor={(item) => String(item.date)}
              contentContainerStyle={s.content}
              ListHeaderComponent={
                <View style={{ gap: 14 }}>
                  <Text style={s.title}>Similar mornings</Text>
                  <View style={s.card}>
                    <Text style={s.tag}>
                      REFERENCE · {dateLabel.format(day.date)}
                    </Text>
                    <Text style={s.value}>
                      HRV {day.hrv} ms · Sleep {duration(day.minutes)}
                    </Text>
                    <Text style={s.note}>
                      HRV ±{hrvLimit} ms / Sleep ±{sleepLimit} min
                    </Text>
                  </View>
                  {busy && (
                    <Text style={s.note}>
                      Checking the previous {historyDays} days…
                    </Text>
                  )}
                  {failed && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={search}
                      style={s.button}
                    >
                      <Text style={s.link}>
                        Couldn’t load history. Tap to retry.
                      </Text>
                    </Pressable>
                  )}
                  {result && (
                    <>
                      <Text style={s.value}>
                        {!result.available
                          ? "No comparable mornings"
                          : !result.matches.length
                            ? "No close matches"
                            : result.matches.length +
                              " of " +
                              result.available +
                              " mornings matched"}
                      </Text>
                      <Text style={s.note}>
                        {result.available} of the previous {historyDays} days
                        had both readings.
                        {result.matches.length
                          ? " Closest first."
                          : result.available
                            ? " None met both limits."
                            : " Check sleep and HRV history in Apple Health."}
                      </Text>
                    </>
                  )}
                  {!!result?.matches.length && (
                    <View style={s.card}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: showOutcomes }}
                        style={s.line}
                        hitSlop={8}
                        onPress={() => {
                          if (!showOutcomes) void loadRates();
                          setShowOutcomes(!showOutcomes);
                        }}
                      >
                        <Text style={s.value}>What happened next?</Text>
                        <Text style={s.tag}>{showOutcomes ? "−" : "+"}</Text>
                      </Pressable>
                      {report && (
                        <>
                          <OutcomePanel
                            ratesReady={rates === "ready"}
                            data={report}
                            horizon={horizon}
                            onSelect={setHorizon}
                          />
                          {rates === "loading" && (
                            <Text style={s.note}>Loading resting HR…</Text>
                          )}
                          {rates === "failed" && (
                            <Pressable
                              accessibilityRole="button"
                              onPress={loadRates}
                            >
                              <Text style={s.link}>
                                Resting HR unavailable. Tap to retry.
                              </Text>
                            </Pressable>
                          )}
                        </>
                      )}
                    </View>
                  )}
                </View>
              }
              extraData={report}
              renderItem={({ item: match, index }) => (
                <View key={match.date} style={s.match}>
                  <Text style={s.value}>{dateLabel.format(match.date)}</Text>
                  <View style={s.line}>
                    <Text style={s.body}>
                      HRV {match.hrv} ms · {match.count}{" "}
                      {match.count === 1 ? "sample" : "samples"}
                    </Text>
                    <Text style={s.diff}>{signed(match.hrvDelta)} ms</Text>
                  </View>
                  <View style={s.line}>
                    <Text style={s.body}>Sleep {duration(match.minutes)}</Text>
                    <Text style={s.diff}>{signed(match.sleepDelta)} min</Text>
                  </View>
                  <MatchedWorkouts date={match.date} cache={cache.current} />
                  {report && (
                    <OutcomeDetail
                      ratesReady={rates === "ready"}
                      row={report.rows[index]}
                      horizon={horizon}
                    />
                  )}
                </View>
              )}
            />
          </View>
        </Modal>
      )}
    </>
  );
}
const s = StyleSheet.create({
  button: {
    gap: 4,
    backgroundColor: c.secondaryAction,
    alignItems: "center",
    padding: 15,
    borderRadius: 14,
    marginTop: 10,
  },
  sheet: { flex: 1, backgroundColor: c.background },
  top: { paddingHorizontal: 22, paddingTop: 12 },
  session: {
    backgroundColor: c.panel,
    borderRadius: 12,
    padding: 12,
    gap: 5,
    borderLeftWidth: 2,
    borderLeftColor: c.accent,
  },
  content: { paddingHorizontal: 22, gap: 16, paddingBottom: 52 },
  card: { padding: 18, gap: 10, backgroundColor: c.panel, borderRadius: 16 },
  tag: {
    color: c.accentText,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  done: { minHeight: 44, justifyContent: "center" },
  link: { color: c.text, fontWeight: "700", fontSize: 15 },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
  title: { fontSize: 28, fontWeight: "700", color: c.text },
  value: { color: c.text, fontSize: 17, fontWeight: "600" },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
  body: { color: c.muted, fontSize: 15 },
  diff: { color: c.easier, fontSize: 15, fontVariant: ["tabular-nums"] },
  match: {
    borderTopColor: c.divider,
    borderTopWidth: 1,
    paddingTop: 15,
    gap: 9,
  },
});
