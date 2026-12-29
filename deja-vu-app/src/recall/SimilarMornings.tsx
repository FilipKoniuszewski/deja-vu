import { dailyCard } from "../dailyCard";
import { Chevron } from "../Chevron";
import { useLocalHistory } from "../history/useLocalHistory";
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
import { Skeleton, usePulse } from "../Skeleton";
import { MorningExplorer } from "./MorningExplorer";
import { useExplorer } from "./useExplorer";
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
  finalizeRanking,
  dailyPreview,
  type DailyPreview,
  type SavedSearch,
} from "./dailyReport";
import { WorkoutHeart } from "../health/WorkoutHeart";
import { reportHistory, type DailyReading } from "./outcomes";
import type { Session, WorkoutSummaries } from "../health/workouts";
import {
  clock,
  workoutDetails,
  workoutDuration,
} from "../health/formatWorkout";
import {
  useCallback,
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
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors as c } from "../colors";
import { compareMornings, historyDays, type Morning } from "./compare";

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
  trainingIndex,
  active,
  day,
  load,
  checkIn,
}: {
  trainingIndex?: import("../training/readTraining").Index | null;
  active: boolean;
  day: Morning & { refreshedAt: Date };
  load: RecentLoad | null | undefined;
  /** Today's check-in, which the report card asks for first. */
  checkIn?: MorningCheckInState;
}) {
  const [summaries, setSummaries] = useState<WorkoutSummaries | null>(null);
  const rankingLocked = useRef(false);
  const [ranked, setRanked] = useState<Result>();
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
  const [local, setLocal] = useState<{
    day: typeof day;
    version: string;
    feedback: number;
    preview: DailyPreview;
  }>();
  // An edit invalidates local claims about today's scores immediately, even
  // if the replacement search fails. Saved reports have their own lifecycle.
  const preview =
    local?.day === day &&
    local.version === revision &&
    local.feedback === feedback
      ? local.preview
      : undefined;
  const showPreview = useCallback(
    (entry: SavedSearch) => {
      setLocal({
        day,
        version: entry.version,
        feedback: feedbackRevision(),
        preview: dailyPreview(entry, day.date),
      });
    },
    [day],
  );
  const [attempt, retry] = useState(0);
  const cache = useRef<WorkoutCache>(new Map());
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<DailyReading[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);

  function close() {
    rankingLocked.current = false;
    setSheetVersion(null);
    if (saved.current?.final && saved.current.version === revision) {
      setResult(saved.current.final);
      showPreview(saved.current);
      setRanked(saved.current.final);
    }
  }
  const includeTraining = !!(load?.threeDays.complete || load?.week.complete);
  const enabled =
    (open || (active && today)) && !day.partial && !!day.hrv && !!day.minutes;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setBusy(true);
    setFailed(false);
    setRanked(undefined);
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
        showPreview(entry);
        setRanked(entry.final);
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
            showPreview(entry);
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
  }, [enabled, day, version, attempt, showPreview]);
  const loadReady = load !== undefined;
  useEffect(() => {
    const entry = saved.current;
    if (
      !enabled ||
      busy ||
      failed ||
      !loadReady ||
      !result ||
      ranked === result ||
      !entry ||
      entry.version !== version ||
      entry.search.result !== result
    )
      return;
    const controller = new AbortController();
    void finalizeRanking(entry, day, includeTraining, controller.signal).then(
      (next) => {
        if (!next || controller.signal.aborted || saved.current !== entry)
          return;
        // An expanded list keeps its dates until close() applies the cached result.
        if (rankingLocked.current) return;
        setRanked(next);
        setResult(next);
        showPreview(entry);
      },
    );
    return () => controller.abort();
  }, [
    enabled,
    busy,
    failed,
    loadReady,
    result,
    ranked,
    version,
    day,
    includeTraining,
    showPreview,
  ]);

  useEffect(() => {
    const entry = saved.current;
    if (!active || open) {
      // On return, let retries finish before history saves this ranking again.
      setSettled(undefined);
      return;
    }
    if (
      !today ||
      !entry ||
      !result ||
      ranked !== result ||
      busy ||
      failed ||
      entry.version !== revision
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    const update = () => {
      if (!signal.aborted) showPreview(entry);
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
    ranked,
    summaries,
    busy,
    failed,
    open,
    feedback,
    revision,
    showPreview,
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
      ranked !== result ||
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
    ranked,
    revision,
    feedback,
  ]);
  const usable = !day.partial && !!day.hrv && !!day.minutes;
  const localSaveFailed = useLocalHistory(usable ? snapshot : null, checkIn);
  const ai = announced(
    useDailyAI(
      snapshot,
      active && today && usable ? day.date : null,
      trainingIndex,
    ),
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
    rankingLocked.current = true;
    if (failed) retry((v) => v + 1);
    if (!today) setBusy(true);
    setSheetVersion(revision);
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
      {localSaveFailed && (
        <Text accessibilityLiveRegion="polite" style={s.note}>
          Couldn’t save the local summary to history.
        </Text>
      )}
      {open && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={close}
        >
          <ExplorerSheet
            reference={{ date: day.date, minutes: day.minutes, hrv: day.hrv }}
            today={today}
            history={history}
            result={result}
            loading={busy}
            failed={failed}
            retry={search}
            close={close}
            cache={cache.current}
          />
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
  const glance =
    first ??
    (preview?.experience?.outsideGroup
      ? "One experience outside this group"
      : preview?.experience?.body) ??
    preview?.training ??
    preview?.recovery;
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
          DEJA VU · MORNING REPORT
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
          {preview?.closeCheckIns
            ? "You’ve been here before"
            : "Your past mornings"}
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
                {!!preview?.checkInSummary && (
                  <Text style={s.note}>{preview.checkInSummary}</Text>
                )}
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

const noMatches: Result["matches"] = [];
function ExplorerSheet({
  reference,
  today,
  history,
  result,
  loading,
  failed,
  retry,
  close,
  cache,
}: {
  reference: { date: number; minutes: number; hrv: number };
  today: boolean;
  history: DailyReading[];
  result: Result | null;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  close: () => void;
  cache: WorkoutCache;
}) {
  const matches = loading ? noMatches : (result?.matches ?? noMatches);
  const { days, report, sessions, rates, entries } = useExplorer(
    matches,
    reference.date,
    history,
  );
  const issues = [
    {
      label: "Workout history",
      failed: sessions.data === null,
      retry: sessions.retry,
    },
    {
      label: "Resting heart rate",
      failed: rates.data === null,
      retry: rates.retry,
    },
    {
      label: "Morning check-ins",
      failed: entries.data === null || entries.data?.incomplete,
      retry: entries.retry,
    },
  ];
  return (
    <MorningExplorer
      {...{ days, reference, today, report, failed, loading, retry, close }}
      available={result?.available ?? 0}
      workoutsReady={!!sessions.data}
      notice={
        <>
          {matches.length > 0 && sessions.data === undefined && (
            <Skeleton loading variant="workout" label="Loading workouts">
              {null}
            </Skeleton>
          )}
          {issues
            .filter((issue) => issue.failed)
            .map((issue) => (
              <Pressable
                key={issue.label}
                accessibilityRole="button"
                onPress={issue.retry}
                style={s.retry}
              >
                <Text style={s.note}>{issue.label} incomplete · Retry</Text>
              </Pressable>
            ))}
        </>
      }
      details={(date) => <MatchedWorkouts date={date} cache={cache} />}
    />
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
  retry: { minHeight: 44, justifyContent: "center" },
  session: {
    backgroundColor: c.panel,
    borderRadius: 12,
    padding: 12,
    gap: 5,
    borderLeftWidth: 2,
    borderLeftColor: c.accent,
  },
  link: { color: c.text, fontWeight: "700", fontSize: 15 },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
});
