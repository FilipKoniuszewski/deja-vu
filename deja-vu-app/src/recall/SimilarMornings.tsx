import { dailyCard } from "../dailyCard";
import { Chevron } from "../Chevron";
import { useDailyAI } from "./useDailyAI";
import type { Snapshot } from "./dailySnapshot";
import { DailySummary } from "./DailySummary";
import { announced, awaitingReport, matchCount } from "./heldReport";
import { checkInTool, ReportTools } from "./ReportTools";
import { useReportMotion } from "./ReportControls";
import {
  CheckInPrompt,
  type MorningCheckInState,
} from "../checkin/MorningCheckIn";

import { useToday } from "../useToday";
import { localDay } from "../checkin/morning";
import { comparableSleepingHR } from "../health/metrics";
import { Skeleton, usePulse } from "../Skeleton";
import { morningReport } from "./morningReport";
import { TrainingOutcomes } from "./TrainingOutcomes";
import {
  feedbackRevision,
  subscribeFeedback,
  morningRevision,
  subscribeMorning,
} from "../checkin/store";
import { zoneRevision, subscribeZones } from "../health/zoneStore";
import type { RecentLoad } from "../health/recentLoad";
import { shiftDay } from "../health/dayNavigation";
import {
  dailyRecovery,
  dailyRecoveryLoads,
  dailyTraining,
  dailyWorkouts,
  dailySearch,
  dailyPreview,
  type DailyPreview,
  type SavedSearch,
} from "./dailyReport";
import { WorkoutHeart } from "../health/WorkoutHeart";
import { HorizonTabs, OutcomeDetail, type RatesState } from "./OutcomePanel";
import {
  outcomes,
  reportHistory,
  type DailyReading,
  type Horizon,
} from "./outcomes";
import type { Session, WorkoutSummaries } from "../health/workouts";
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
  Animated,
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
  type Match,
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
  return (
    <MatchedWorkoutList
      sessions={sessions}
      failed={failed}
      onRetry={() => retry(attempt + 1)}
    />
  );
}

/** Workouts recorded on a matched date, each with its heart rate button. */
export function MatchedWorkoutList({
  sessions,
  failed,
  onRetry,
}: {
  /** `null` while loading. */
  sessions: Session[] | null;
  failed: boolean;
  onRetry: () => void;
}) {
  if (failed)
    return (
      <Pressable accessibilityRole="button" onPress={onRetry} style={s.session}>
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
  checkIn,
}: {
  active: boolean;
  day: Morning & { refreshedAt: Date };
  load: RecentLoad | null | undefined;
  /** Today's check-in, which the report card asks for first. */
  checkIn?: MorningCheckInState;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [summaries, setSummaries] = useState<WorkoutSummaries | null>(null);
  const rankingLocked = useRef(false);
  const [phase, setPhase] = useState<
    "idle" | "checking" | "applied" | "unavailable"
  >("idle");
  const saved = useRef<SavedSearch | null>(null);
  const morning = useSyncExternalStore(subscribeMorning, morningRevision);
  const feedback = useSyncExternalStore(subscribeFeedback, feedbackRevision);
  const zones = useSyncExternalStore(subscribeZones, zoneRevision);
  const revision = morning + "-" + zones;
  // Hold a single search generation while the user explores its dates.
  const [sheetVersion, setSheetVersion] = useState<string | null>(null);
  const open = sheetVersion !== null;
  const version = sheetVersion ?? revision;
  const today = useToday() === localDay(new Date(day.date));

  const [settled, setSettled] = useState<Omit<Snapshot, "week">>();
  const [preview, setPreview] = useState<DailyPreview>();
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
  const request = useRef<AbortController | null>(null);

  function close() {
    ratesVersion.current++;
    setShowOutcomes(false);
    setShowMornings(false);
    setRates("idle");
    setSheetVersion(null);
    if (saved.current?.final && saved.current.version === revision) {
      setResult(saved.current.final);
      setPreview(dailyPreview(saved.current, day.date));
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
          setPreview(dailyPreview(entry, day.date));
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
    ratesVersion.current++;
    setRates("idle");
    setBusy(true);
    setFailed(false);
    setPhase("idle");
    async function run() {
      try {
        const { searchMornings } = await import("./search");
        if (signal.aborted) return;
        const entry = await dailySearch(day, version, signal, searchMornings);
        if (signal.aborted) return;
        saved.current = entry;
        setSummaries(entry.summaries);
        setResult(entry.final ?? entry.search.result);
        setHistory(reportHistory(entry.search.history));
        setPreview(dailyPreview(entry, day.date));
        setPhase(entry.final ? "applied" : "idle");
        if (!entry.summaries && entry.search.result?.available) {
          void dailyWorkouts(entry, signal, async (signal) => {
            const { workoutSummaries } = await import("../health/workouts");
            return workoutSummaries(
              shiftDay(day.date, -historyDays),
              day.date,
              signal,
            );
          }).then(() => {
            if (signal.aborted) return;
            if (!entry.summaries) {
              return;
            }
            setSummaries(entry.summaries);
            setPreview(dailyPreview(entry, day.date));
          });
        }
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
    if (
      !active ||
      !today ||
      !entry ||
      !result ||
      busy ||
      failed ||
      open ||
      entry.version !== revision
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    const update = () => {
      if (!signal.aborted) setPreview(dailyPreview(entry, day.date));
    };
    update();

    const recovery = dailyRecovery(entry, day.date, signal).then(update);
    const training = summaries
      ? dailyTraining(entry, day.date, signal).then(update)
      : Promise.resolve();
    Promise.allSettled([recovery, training])
      .then(async (reads) => {
        if (!summaries || signal.aborted) return;
        await dailyRecoveryLoads(entry, day.date, signal);
        update();
        if (
          !signal.aborted &&
          reads.every((read) => read.status === "fulfilled") &&
          entry.summaries === summaries &&
          entry.training?.result === result &&
          entry.training.revision === feedback
        )
          setSettled((previous) =>
            previous?.entry === entry &&
            previous.day === day &&
            previous.result === result &&
            previous.feedback === feedback
              ? previous
              : { day, entry, result, feedback },
          );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [
    active,
    today,
    day,
    result,
    summaries,
    busy,
    failed,
    open,
    feedback,
    revision,
  ]);

  const snapshot = useMemo(() => {
    if (
      !settled ||
      !active ||
      !today ||
      open ||
      failed ||
      busy ||
      load === undefined ||
      settled.day !== day ||
      settled.result !== result ||
      settled.entry.version !== revision ||
      settled.feedback !== feedback
    )
      return null;
    return { ...settled, week: load?.week ?? null };
  }, [
    settled,
    active,
    today,
    open,
    failed,
    busy,
    load,
    day,
    result,
    revision,
    feedback,
  ]);
  const usable = !day.partial && !!day.hrv && !!day.minutes;
  const ai = announced(
    useDailyAI(snapshot, active && today && usable ? day.date : null),
    preview,
  );

  if (day.partial || !day.hrv || !day.minutes)
    return today && checkIn ? (
      <MorningReportCard
        date={day.date}
        failed={false}
        busy={false}
        checkIn={checkIn}
        onSearch={() => {}}
        unavailable={<SearchUnavailable day={day} today />}
      />
    ) : (
      <SearchUnavailable day={day} today={today} />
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
    if (!saved.current?.final && phase === "unavailable") setPhase("idle");
    setSheetVersion(revision);
  }
  function renderDay(match: Result["matches"][number]) {
    return (
      <>
        <DayComparison reference={day.date} match={match} />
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
        <MorningReportCard
          {...{ preview, failed, ai, busy, checkIn }}
          date={day.date}
          onSearch={search}
        />
      ) : (
        <SearchAction
          today={false}
          busy={busy}
          failed={failed}
          onPress={search}
        />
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
                <SearchSummary
                  day={{ date: day.date, hrv: day.hrv, minutes: day.minutes }}
                  result={result}
                  loading={busy || (!result && !failed)}
                  failed={failed}
                  onRetry={search}
                  showOutcomes={showOutcomes}
                  onOutcomes={() => {
                    rankingLocked.current = true;
                    if (!showOutcomes) {
                      setHorizon(1);
                      void loadRates();
                    }
                    setShowOutcomes(!showOutcomes);
                  }}
                  summary={summary}
                  outcomes={
                    report &&
                    result && (
                      <>
                        <HorizonTabs horizon={horizon} onSelect={setHorizon} />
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
                    )
                  }
                  showMornings={showMornings}
                  onMornings={() => {
                    setExpanded(null);
                    rankingLocked.current = true;
                    setShowMornings(!showMornings);
                  }}
                />
              }
              extraData={{ expanded, summaries, report }}
              renderItem={({ item: match, index }) => {
                const shown = expanded === match.date;
                return (
                  <MatchRow
                    match={match}
                    workouts={
                      summaries ? (summaries.get(match.date) ?? []) : undefined
                    }
                    shown={shown}
                    onToggle={() => setExpanded(shown ? null : match.date)}
                  >
                    {shown && renderDay(match)}
                    {shown && report && (
                      <OutcomeDetail
                        ratesReady={rates === "ready"}
                        row={report.rows[index]}
                        horizon={horizon}
                      />
                    )}
                  </MatchRow>
                );
              }}
            />
          </View>
        </Modal>
      )}
    </>
  );
}
/** Why a morning cannot be matched yet. */
export function SearchUnavailable({
  day,
  today,
}: {
  day: Pick<Morning, "partial"> & { refreshedAt: Date };
  today: boolean;
}) {
  return (
    <Text style={s.note}>
      {day.partial
        ? today && day.refreshedAt.getHours() < 12
          ? "Refresh after sleep ends to compare mornings."
          : "This sleep window is incomplete."
        : "Matching needs sleep and overnight HRV."}
    </Text>
  );
}

/** Main action of today's report and of an earlier day. Opens the similar mornings sheet. */
export function SearchAction({
  today,
  busy,
  failed,
  onPress,
}: {
  today: boolean;
  busy: boolean;
  failed: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy }}
      accessibilityLabel={
        today ? "Explore similar mornings" : "Find mornings like this one"
      }
      accessibilityHint={
        !today
          ? `Searches the previous ${historyDays} days on this device`
          : failed
            ? "Retries the search and opens the report"
            : "Opens the report and matching dates"
      }
      onPress={onPress}
      style={({ pressed }) => [s.reportAction, pressed && { opacity: 0.7 }]}
    >
      <Text style={s.reportActionText}>
        {today ? "Explore similar mornings" : "Find mornings like this one"}
      </Text>
      <Chevron direction="right" color={c.background} />
    </Pressable>
  );
}

// Collapsed report cards stay collapsed for that date until the app restarts.
const collapsedDays = new Set<number>();

/** Today's morning report: asks for the check-in first, then shows the report. */
export function MorningReportCard({
  date,
  preview,
  failed,
  ai,
  busy,
  checkIn,
  unavailable,
  onSearch,
}: Omit<Parameters<typeof DailySummary>[0], "action"> & {
  date: number;
  busy: boolean;
  /** Why mornings cannot be compared yet. Replaces the report and search. */
  unavailable?: React.ReactNode;
  onSearch: () => void;
}) {
  const [collapsed, setCollapsed] = useState(() => collapsedDays.has(date));
  const animate = useReportMotion();
  const gate =
    !checkIn || checkIn.error || checkIn.entry
      ? null
      : checkIn.busy
        ? "loading"
        : "prompt";
  const count = matchCount(preview?.headline);
  const awaiting = awaitingReport(ai, preview, failed);
  // Keep the header's height while mornings are still being compared.
  const searching = !preview && !failed && !unavailable;
  const pulse = usePulse(awaiting);
  const wait = usePulse(searching);
  const [first] = ai?.text?.split("\n\n") ?? [];
  const glance = first ?? preview?.training ?? preview?.recovery;
  function toggle() {
    animate();
    if (collapsed) collapsedDays.delete(date);
    else collapsedDays.add(date);
    setCollapsed(!collapsed);
  }
  return (
    <View style={dailyCard.report}>
      <View style={s.heroTop}>
        <Text style={[dailyCard.kicker, { flex: 1 }]}>
          DÉJÀ VU · MORNING REPORT
        </Text>
        {!gate && (!!ai?.text || awaiting) && (
          <Animated.Image
            accessible={!awaiting}
            accessibilityLabel="AI-generated report"
            source={require("../../assets/icons/sparkles.png")}
            style={{
              width: 23,
              height: 23,
              tintColor: c.accentText,
              opacity: pulse,
            }}
          />
        )}
        {!gate && !unavailable && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={collapsed ? "Expand report" : "Collapse report"}
            accessibilityState={{ expanded: !collapsed }}
            hitSlop={10}
            onPress={toggle}
            style={s.collapse}
          >
            <Chevron expanded={!collapsed} />
          </Pressable>
        )}
      </View>
      {/* A saved report exists only when mornings matched, so it can keep the title. */}
      {!gate && !collapsed && (!!count || !!ai?.text) && (
        <Text accessibilityRole="header" style={[dailyCard.title, s.heroTitle]}>
          You’ve been here before
        </Text>
      )}
      {!gate && !collapsed && searching && !ai?.text && (
        <Animated.View style={[s.heroTitle, s.titleSpace, { opacity: wait }]}>
          <View style={[s.bar, { width: 210, height: 16 }]} />
        </Animated.View>
      )}
      {gate === "loading" ? (
        <Skeleton loading variant="report" label="Loading morning check-in">
          {null}
        </Skeleton>
      ) : gate === "prompt" ? (
        <CheckInPrompt
          busy={checkIn!.busy}
          onEdit={checkIn!.edit}
          onSkip={checkIn!.skip}
        />
      ) : collapsed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show report"
          onPress={toggle}
          style={{ gap: 4 }}
        >
          <Text style={s.compactTitle} numberOfLines={2}>
            {preview?.headline ?? "Morning report"}
          </Text>
          <View style={s.compactLine}>
            {!!glance && (
              <Text style={[s.note, { flex: 1 }]} numberOfLines={1}>
                {glance}
              </Text>
            )}
            <Text style={s.showReport}>Show report</Text>
          </View>
        </Pressable>
      ) : (
        <>
          {count ? (
            <View style={s.countRow}>
              <Text style={s.count}>{count.count}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.countText}>{count.noun}</Text>
                {!!preview?.workoutSummary && (
                  <Text style={s.note}>{preview.workoutSummary}</Text>
                )}
              </View>
            </View>
          ) : searching ? (
            <Animated.View
              accessible
              accessibilityLabel="Finding similar mornings"
              style={[s.countRow, { minHeight: 50, opacity: wait }]}
            >
              <View style={[s.bar, { width: 50, height: 34 }]} />
              <View style={{ flex: 1, gap: 10 }}>
                <View style={[s.bar, { width: 120 }]} />
                <View style={[s.bar, { width: 170 }]} />
              </View>
            </Animated.View>
          ) : preview ? (
            <View style={{ gap: 4 }}>
              <Text style={s.headline}>{preview.headline}</Text>
              {!!preview.workoutSummary && (
                <Text style={s.note}>{preview.workoutSummary}</Text>
              )}
            </View>
          ) : null}
          {unavailable ? (
            <>
              {unavailable}
              {checkIn && <ReportTools tools={[checkInTool(checkIn)]} />}
              {!!checkIn?.error && <Text style={s.note}>{checkIn.error}</Text>}
            </>
          ) : (
            <DailySummary
              preview={preview}
              failed={failed}
              ai={ai}
              checkIn={checkIn}
              action={
                <SearchAction
                  today
                  busy={busy}
                  failed={failed}
                  onPress={onSearch}
                />
              }
            />
          )}
        </>
      )}
    </View>
  );
}

/** Top of the similar mornings sheet: the reference morning, search state, outcomes and the list toggle. */
export function SearchSummary({
  day,
  result,
  loading,
  failed,
  onRetry,
  showOutcomes,
  onOutcomes,
  summary,
  outcomes,
  showMornings,
  onMornings,
}: {
  day: { date: number; hrv: number; minutes: number };
  result: Result | null;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  showOutcomes: boolean;
  onOutcomes: () => void;
  /** Count summary of what followed the matched mornings. */
  summary: string;
  /** Horizon tabs and the report, shown while outcomes are expanded. */
  outcomes?: React.ReactNode;
  showMornings: boolean;
  onMornings: () => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <Text style={s.title}>Similar mornings</Text>
      <View style={s.card}>
        <Text style={s.tag}>{dateLabel.format(day.date)}</Text>
        <Text style={s.value}>
          HRV {day.hrv} ms · Sleep {duration(day.minutes)}
        </Text>
        {result?.referenceChange != null && (
          <Text style={s.note}>
            HRV {signed(Math.round(result.referenceChange))}% vs 28D avg
          </Text>
        )}
      </View>
      <Skeleton
        loading={loading}
        variant="search"
        label="Finding similar mornings"
      >
        <>
          {failed && (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={s.button}
            >
              <Text style={s.link}>Couldn’t load history. Tap to retry.</Text>
            </Pressable>
          )}
          {result && !result.matches.length && (
            <Text style={s.value}>
              {result.available ? "No close matches" : "No comparable mornings"}
            </Text>
          )}
          {!!result?.matches.length && (
            <View style={s.card}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showOutcomes }}
                style={[s.line, { flexWrap: "nowrap", minHeight: 44 }]}
                onPress={onOutcomes}
              >
                <Text style={[s.value, { flexShrink: 1 }]}>
                  What happened next?
                </Text>
                <Chevron expanded={showOutcomes} />
              </Pressable>
              {!!summary && <Text style={s.summary}>{summary}</Text>}
              {outcomes}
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
              onPress={onMornings}
            >
              <Text style={[s.link, { flexShrink: 1 }]}>
                {showMornings ? "Hide" : "View"} {result.matches.length}{" "}
                {result.matches.length === 1 ? "morning" : "mornings"}
              </Text>
            </Pressable>
          )}
        </>
      </Skeleton>
    </View>
  );
}

/** One matched morning in the sheet list. Expands to the day's details. */
export function MatchRow({
  match,
  workouts,
  shown,
  onToggle,
  children,
}: {
  match: Match;
  /** Workout labels for the date, `undefined` until summaries load. */
  workouts: { label: string }[] | undefined;
  shown: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={s.match}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: shown }}
        onPress={onToggle}
        style={{ gap: 7 }}
      >
        <View style={s.line}>
          <Text style={s.value}>{dateLabel.format(match.date)}</Text>
        </View>
        <Text style={s.body}>
          HRV {match.hrv} ms
          {match.personalized && match.hrvChange !== null
            ? " (" + signed(Math.round(match.hrvChange)) + "% vs avg)"
            : ""}{" "}
          · Sleep {duration(match.minutes)}
        </Text>
        <View style={s.line}>
          <Text style={[s.link, { flex: 1 }]} numberOfLines={1}>
            {!workouts
              ? "Workout details"
              : !workouts.length
                ? "No workouts found"
                : workouts[0].label +
                  (workouts.length > 1 ? "  +" + (workouts.length - 1) : "")}
          </Text>
          <Chevron expanded={shown} />
        </View>
      </Pressable>
      {children}
    </View>
  );
}

/** Differences between a matched morning and the selected one. */
export function DayComparison({
  reference,
  match,
}: {
  reference: number;
  match: Match;
}) {
  return (
    <View style={s.comparison}>
      <Text style={s.comparisonTitle}>
        Compared with {dateLabel.format(reference)}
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
  );
}

const s = StyleSheet.create({
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 28,
  },
  // Sits close under the kicker row despite the card gap.
  heroTitle: { marginTop: -14 },
  titleSpace: { height: 27, justifyContent: "center" },
  bar: { height: 10, borderRadius: 5, backgroundColor: c.tileEdge },
  collapse: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -6,
  },
  countRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  count: {
    color: c.text,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  countText: { color: c.text, fontSize: 16, fontWeight: "600", lineHeight: 22 },
  headline: { color: c.text, fontSize: 19, lineHeight: 25, fontWeight: "700" },
  compactTitle: {
    color: c.text,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "700",
  },
  compactLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  showReport: { color: c.easier, fontSize: 14, fontWeight: "600" },
  reportActionText: { color: c.background, fontSize: 16, fontWeight: "700" },
  reportAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: c.easier,
    borderRadius: 14,
    minHeight: 50,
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
    justifyContent: "center",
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
