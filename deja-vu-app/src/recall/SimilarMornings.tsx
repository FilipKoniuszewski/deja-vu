import { comparableSleepingHR } from "../health/metrics";
import { Skeleton } from "../Skeleton";
import { morningReport } from "./morningReport";
import { TrainingOutcomes } from "./TrainingOutcomes";
import { morningRevision, subscribeMorning } from "../checkin/store";
import { zoneRevision, subscribeZones } from "../health/zoneStore";
import type { RecentLoad } from "../health/recentLoad";
import { shiftDay } from "../health/dayNavigation";
import {
  dailyRecovery,
  dailySearch,
  dailyText,
  type SavedSearch,
} from "./dailyReport";
import { WorkoutHeart } from "../health/WorkoutHeart";
import { HorizonTabs, OutcomeDetail, type RatesState } from "./OutcomePanel";
import { outcomes, type DailyReading, type Horizon } from "./outcomes";
import type { Session } from "../health/workouts";
import {
  clock,
  workoutDetails,
  workoutDuration,
} from "../health/formatWorkout";
import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  Modal,
  Pressable,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors as c } from "../colors";
import { compareMornings, historyDays, type Morning } from "./compare";

import {
  morningDate as dateLabel,
  morningDifferences,
} from "./morningDifferences";
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
const duration = (m: number) => Math.floor(m / 60) + " h " + (m % 60) + " min";
type Result = NonNullable<ReturnType<typeof compareMornings>>;

type WorkoutCache = Map<number, Promise<Session[]>>;

// Only mounted results ask for full workout details. No outcomes enter the ranking.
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
  return (
    <Skeleton loading={!sessions} variant="workout" label="Loading workouts">
      {!sessions?.length ? (
        <Text style={s.note}>No workouts found</Text>
      ) : (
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
      )}
    </Skeleton>
  );
}

export function SimilarMornings({
  active,
  day,
  load,
}: {
  active: boolean;
  day: Morning & { refreshedAt: Date };
  load: RecentLoad | null | undefined;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [summaries, setSummaries] = useState<Map<number, string[]> | null>(
    null,
  );
  const rankingLocked = useRef(false);
  const [phase, setPhase] = useState<
    "idle" | "checking" | "applied" | "unavailable"
  >("idle");
  const saved = useRef<SavedSearch | null>(null);
  const morning = useSyncExternalStore(subscribeMorning, morningRevision);
  const zones = useSyncExternalStore(subscribeZones, zoneRevision);
  const version = morning + "-" + zones;
  const today = day.date === new Date().setHours(0, 0, 0, 0);
  const [preview, setPreview] = useState<string>();
  const [attempt, retry] = useState(0);
  const cache = useRef<WorkoutCache>(new Map());
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<DailyReading[]>([]);
  const [horizon, setHorizon] = useState<Horizon>(1);
  const [showOutcomes, setShowOutcomes] = useState(false);
  const [rates, setRates] = useState<RatesState>("idle");
  const ratesVersion = useRef(0);
  const [showMornings, setShowMornings] = useState(false);
  const nextDay = useMemo(
    () => (result ? outcomes(result.matches, history, day.date, 1) : null),
    [result, history, day.date],
  );
  const summary = nextDay
    ? morningReport(nextDay, summaries, !showOutcomes)
    : "";
  const report = useMemo(
    () =>
      !showOutcomes || !result
        ? null
        : horizon === 1
          ? nextDay
          : outcomes(result.matches, history, day.date, horizon),
    [showOutcomes, result, history, day.date, horizon, nextDay],
  );
  async function loadRates() {
    if (!result?.matches.length || rates === "loading" || rates === "ready")
      return;
    const signal = request.current?.signal;
    const version = ++ratesVersion.current;
    setRates("loading");
    try {
      const { readRestingHistory } = await import("../health/readHealth");
      const values = await readRestingHistory(
        Math.min(...result.matches.map((m) => m.date)),
        day.date,
      );
      if (signal?.aborted || version !== ratesVersion.current) return;
      setHistory((prev) =>
        prev.map((row) => ({ ...row, resting: values.get(row.date) ?? null })),
      );
      setRates("ready");
    } catch {
      if (!signal?.aborted && version === ratesVersion.current)
        setRates("failed");
    }
  }
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const request = useRef<AbortController | null>(null);

  function close() {
    ratesVersion.current++;
    setShowOutcomes(false);
    setShowMornings(false);
    setOpen(false);
    if (saved.current?.final && saved.current.version === version) {
      setResult(saved.current.final);
      setPreview(dailyText(saved.current, day.date));
      setPhase("applied");
    }
  }
  const includeTraining = !!(load?.threeDays.complete || load?.week.complete);
  const canRefine =
    includeTraining ||
    (load !== undefined && comparableSleepingHR(day) !== null);
  const shouldRefine =
    open &&
    !busy &&
    !failed &&
    canRefine &&
    (phase === "idle" || phase === "checking");
  useEffect(() => {
    if (!shouldRefine || !result?.available || !saved.current) return;
    const controller = new AbortController();
    const entry = saved.current;
    setPhase("checking");
    entry.search
      .refine(controller.signal, includeTraining)
      .then((next) => {
        if (controller.signal.aborted) return;
        if (
          !next ||
          (!next.matches.some((m) => m.load || m.sleepingDelta !== null) &&
            next.matches.every((m, i) => result.matches[i]?.date === m.date) &&
            next.matches.length === result.matches.length)
        ) {
          setPhase("unavailable");
          return;
        }
        entry.final = next;
        // Preserve the dates once the user starts exploring this search.
        if (!rankingLocked.current) {
          setResult(next);
          setPreview(dailyText(entry, day.date));
        }
        setPhase("applied");
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhase("unavailable");
      });
    return () => controller.abort();
  }, [shouldRefine, result, includeTraining]);
  const enabled =
    (open || (active && today)) && !day.partial && !!day.hrv && !!day.minutes;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setBusy(true);
    setFailed(false);
    setPhase("idle");
    async function run() {
      try {
        const { searchMornings } = await import("./search");
        if (signal.aborted) return;
        const entry = await dailySearch(
          day,
          version,
          signal,
          searchMornings,
          async () => {
            const { workoutSummaries } = await import("../health/workouts");
            return workoutSummaries(shiftDay(day.date, -historyDays), day.date);
          },
        );
        if (signal.aborted) return;
        saved.current = entry;
        setSummaries(entry.summaries);
        setResult(entry.final ?? entry.search.result);
        setHistory(
          entry.search.history.map(({ date, hrv }) => ({
            date,
            hrv,
            resting: null,
          })),
        );
        setPreview(dailyText(entry, day.date));
        setPhase(entry.final ? "applied" : "idle");
      } catch {
        if (!signal.aborted) {
          setFailed(true);
          setResult(null);
          controller.abort();
        }
      } finally {
        if (request.current === controller) setBusy(false);
      }
    }
    const timer = setTimeout(run, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
      request.current = null;
    };
  }, [enabled, day, version, attempt]);
  useEffect(() => {
    const entry = saved.current;
    if (!active || !today || !entry || !result || busy || failed || open)
      return;
    const controller = new AbortController();
    dailyRecovery(entry, day.date, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) setPreview(dailyText(entry, day.date));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [active, today, day.date, result, busy, failed, open]);

  if (day.partial || !day.hrv || !day.minutes)
    return (
      <Text style={s.note}>
        {day.partial
          ? "Refresh after sleep ends to compare mornings."
          : "Matching needs sleep and overnight HRV."}
      </Text>
    );
  function search() {
    rankingLocked.current = false;
    setExpanded(null);
    setShowMornings(false);
    setShowOutcomes(false);
    setHorizon(1);
    setRates("idle");
    if (failed) retry((v) => v + 1);
    if (!today) setBusy(true);
    setOpen(true);
  }
  function renderDay(match: Result["matches"][number]) {
    return (
      <>
        <View style={s.comparison}>
          <Text style={s.comparisonTitle}>
            Compared with {dateLabel.format(day.date)}
          </Text>
          {morningDifferences(match).map(({ label, value }) => (
            <View
              key={label}
              accessible
              accessibilityLabel={label + ", " + value}
              style={s.line}
            >
              <Text style={s.body}>{label}</Text>
              <Text style={s.diff}>{value}</Text>
            </View>
          ))}
        </View>
        <MatchedWorkouts
          key={match.date}
          date={match.date}
          cache={cache.current}
        />
      </>
    );
  }
  return (
    <>
      {today ? (
        <View style={s.daily}>
          <Text accessibilityRole="header" style={s.tag}>
            MORNING REPORT
          </Text>
          <Skeleton
            loading={!preview && !failed}
            label="Finding similar mornings"
          >
            {preview ? <Text style={s.summary}>{preview}</Text> : null}
          </Skeleton>
          {failed && <Text style={s.note}>Couldn’t update your report.</Text>}
          <Pressable
            accessibilityRole="button"
            onPress={search}
            style={[s.line, { minHeight: 44 }]}
          >
            <Text style={s.link}>
              {failed
                ? "Try again →"
                : busy && preview
                  ? "Updating…"
                  : "Explore similar mornings →"}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityHint={`Searches the previous ${historyDays} days on this device`}
          onPress={search}
          style={s.button}
        >
          <Text style={s.link}>Find similar mornings →</Text>
        </Pressable>
      )}
      {open && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={close}
        >
          <View style={s.sheet}>
            <View style={s.top}>
              <View style={s.line}>
                <Text style={s.tag}>DÉJÀ VU</Text>
                <Pressable
                  accessibilityRole="button"
                  style={s.done}
                  onPress={close}
                >
                  <Text style={s.link}>Done</Text>
                </Pressable>
              </View>
            </View>
            <FlatList
              data={showMornings ? (result?.matches ?? []) : []}
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={3}
              keyExtractor={(item) => String(item.date)}
              contentContainerStyle={s.content}
              ListHeaderComponent={
                <View style={{ gap: 14 }}>
                  <Text style={s.title}>Similar mornings</Text>
                  <View style={s.card}>
                    <Text style={s.tag}>{dateLabel.format(day.date)}</Text>
                    <Text style={s.value}>
                      HRV {day.hrv} ms · Sleep {duration(day.minutes)}
                    </Text>
                    {result?.referenceChange != null && (
                      <Text style={s.note}>
                        HRV {signed(Math.round(result.referenceChange))}% vs 28D
                        avg
                      </Text>
                    )}
                  </View>
                  <Skeleton
                    loading={busy || (!result && !failed)}
                    variant="search"
                    label="Finding similar mornings"
                  >
                    <>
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
                      {result && !result.matches.length && (
                        <Text style={s.value}>
                          {result.available
                            ? "No close matches"
                            : "No comparable mornings"}
                        </Text>
                      )}
                      {!!result?.matches.length && (
                        <View style={s.card}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ expanded: showOutcomes }}
                            style={s.line}
                            hitSlop={8}
                            onPress={() => {
                              rankingLocked.current = true;
                              if (!showOutcomes) {
                                setHorizon(1);
                                void loadRates();
                              }
                              setShowOutcomes(!showOutcomes);
                            }}
                          >
                            <Text style={s.value}>What happened next?</Text>
                            <Text style={s.tag}>
                              {showOutcomes ? "−" : "+"}
                            </Text>
                          </Pressable>
                          {!!summary && (
                            <Text style={s.summary}>{summary}</Text>
                          )}
                          {report && (
                            <>
                              <HorizonTabs
                                horizon={horizon}
                                onSelect={setHorizon}
                              />
                              <TrainingOutcomes
                                nextDay={nextDay!}
                                renderDay={renderDay}
                                reference={day.date}
                                matches={result.matches}
                                report={report}
                                rates={rates}
                                onRetry={loadRates}
                              />
                            </>
                          )}
                        </View>
                      )}
                      {!!result?.matches.length && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: showMornings }}
                          style={({ pressed }) => [
                            s.line,
                            s.browse,
                            pressed && { opacity: 0.65 },
                          ]}
                          onPress={() => {
                            setExpanded(null);
                            rankingLocked.current = true;
                            setShowMornings(!showMornings);
                          }}
                        >
                          <Text style={[s.link, { flexShrink: 1 }]}>
                            {showMornings ? "Hide" : "View"}{" "}
                            {result.matches.length}{" "}
                            {result.matches.length === 1
                              ? "morning"
                              : "mornings"}
                          </Text>
                          <Text style={s.tag}>{showMornings ? "−" : "+"}</Text>
                        </Pressable>
                      )}
                    </>
                  </Skeleton>
                </View>
              }
              extraData={{ expanded, summaries, report }}
              renderItem={({ item: match, index }) => {
                const shown = expanded === match.date;
                const sessions = summaries?.get(match.date);
                return (
                  <View style={s.match}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: shown }}
                      onPress={() => setExpanded(shown ? null : match.date)}
                      style={{ gap: 7 }}
                    >
                      <View style={s.line}>
                        <Text style={s.value}>
                          {dateLabel.format(match.date)}
                        </Text>
                      </View>
                      <Text style={s.body}>
                        HRV {match.hrv} ms
                        {match.personalized && match.hrvChange !== null
                          ? " (" +
                            signed(Math.round(match.hrvChange)) +
                            "% vs avg)"
                          : ""}{" "}
                        · Sleep {duration(match.minutes)}
                      </Text>
                      <View style={s.line}>
                        <Text style={[s.link, { flex: 1 }]} numberOfLines={1}>
                          {!summaries
                            ? "Workout details"
                            : !sessions
                              ? "No workouts found"
                              : sessions[0] +
                                (sessions.length > 1
                                  ? "  +" + (sessions.length - 1)
                                  : "")}
                        </Text>
                        <Text style={s.tag}>{shown ? "−" : "+"}</Text>
                      </View>
                    </Pressable>
                    {shown && renderDay(match)}
                    {shown && report && (
                      <OutcomeDetail
                        ratesReady={rates === "ready"}
                        row={report.rows[index]}
                        horizon={horizon}
                      />
                    )}
                  </View>
                );
              }}
            />
          </View>
        </Modal>
      )}
    </>
  );
}
const s = StyleSheet.create({
  daily: {
    marginTop: 10,
    padding: 14,
    gap: 6,
    borderRadius: 14,
    backgroundColor: c.background,
  },
  button: {
    gap: 4,
    backgroundColor: c.secondaryAction,
    alignItems: "center",
    padding: 15,
    borderRadius: 14,
    marginTop: 10,
  },
  browse: {
    flexWrap: "nowrap",
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.tileEdge,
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
  summary: { color: c.text, fontSize: 15, lineHeight: 22 },
  body: { color: c.muted, fontSize: 15 },
  comparison: {
    backgroundColor: c.background,
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginVertical: 3,
  },
  comparisonTitle: {
    color: c.easier,
    fontSize: 14,
    fontWeight: "600",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.tileEdge,
  },
  diff: {
    color: c.text,
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  match: {
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 16,
    gap: 9,
  },
});
