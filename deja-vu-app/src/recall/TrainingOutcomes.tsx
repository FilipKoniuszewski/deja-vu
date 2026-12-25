import { loadComparison } from "./dailyReport";
import { HrvByLoad } from "./HrvByLoad";
import { FamiliarMornings } from "./FamiliarMornings";
import type { Match } from "./morningDifferences";
import { OutcomePanel, type RatesState } from "./OutcomePanel";
import { ReportPreview } from "./ReportPreview";
import { reportObservations } from "./reportObservations";
import {
  RecoveryPanel,
  RecoveryByLoad,
  useRecovery,
  type Recovery,
} from "./RecoveryPanel";
import { dailyLoadSummary, type classifyDailyLoads } from "./dailyLoad";
import { Skeleton } from "../Skeleton";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c, loadColors } from "../colors";
import { subscribeZones, zoneRevision } from "../health/zoneStore";
import {
  averageZoneLabel,
  trainingHrvComparison,
  workoutCountSummary,
  trainingSummary,
  type SessionOutcome,
} from "./trainingSummary";
import type { Outcomes } from "./outcomes";

const comparisonColors = {
  ...loadColors,
  Easy: c.easier,
  Moderate: c.fitness,
  Hard: c.accentText,
  "1 workout": c.easier,
  "2+ workouts": c.fitness,
  Mixed: c.muted,
  Unclassified: c.muted,
} as const;

function count(n: number, noun: string) {
  return n + " " + noun + (n === 1 ? "" : "s");
}

export function TrainingOutcomes({
  nextDay,
  renderDay,
  reference,
  matches,
  report,
  rates,
  onRetry,
}: {
  reference: number;
  matches: readonly Match[];
  nextDay: Outcomes;
  renderDay: (match: Match) => React.ReactNode;
  report: Outcomes;
  rates: RatesState;
  onRetry: () => void;
}) {
  const [analysis, setAnalysis] = useState(false);
  const [mode, setMode] = useState<Mode>("By count");
  const revision = useSyncExternalStore(subscribeZones, zoneRevision);
  const [attempt, retry] = useState(0);
  const [sessions, setSessions] = useState<SessionOutcome[] | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setSessions(undefined);
    import("./readTrainingOutcomes")
      .then(({ readTrainingOutcomes }) => readTrainingOutcomes(matches, signal))
      .then((data) => {
        if (!signal.aborted) setSessions(data);
      })
      .catch(() => {
        if (!signal.aborted) setSessions(null);
      });
    return () => controller.abort();
  }, [matches, revision, attempt]);
  const byLoad = analysis && mode === "By load";
  const [loadResult, setLoadResult] = useState<{
    sessions: SessionOutcome[];
    data: ReturnType<typeof classifyDailyLoads> | null;
  }>();
  const loads =
    loadResult && loadResult.sessions === sessions
      ? loadResult.data
      : undefined;
  useEffect(() => {
    if (!byLoad || !sessions || loads !== undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    import("./readTrainingOutcomes")
      .then(({ readDailyLoads }) => readDailyLoads(matches, sessions, signal))
      .then((data) => {
        if (!signal.aborted) setLoadResult({ sessions, data });
      })
      .catch(() => {
        if (!signal.aborted) setLoadResult({ sessions, data: null });
      });
    return () => controller.abort();
  }, [byLoad, sessions, matches, loads]);
  const recovery = useRecovery({
    matches,
    reference,
    report,
    loads: byLoad ? (loads ?? undefined) : undefined,
  });
  return (
    <TrainingOutcomesView
      {...{ nextDay, renderDay, matches, report, rates, onRetry }}
      {...{ sessions, loads, recovery, analysis, mode }}
      onAnalysis={setAnalysis}
      onMode={setMode}
      onRetrySessions={() => retry((v) => v + 1)}
      onRetryLoads={() => setLoadResult(undefined)}
    />
  );
}

type Mode = "By count" | "By intensity" | "By load";

/** Report for the selected morning, with optional comparisons across matched days and their workouts. */
export function TrainingOutcomesView({
  nextDay,
  renderDay,
  matches,
  report,
  rates,
  onRetry,
  sessions,
  loads,
  recovery,
  analysis,
  mode,
  onAnalysis,
  onMode,
  onRetrySessions,
  onRetryLoads,
}: {
  matches: readonly Match[];
  nextDay: Outcomes;
  renderDay: (match: Match) => React.ReactNode;
  report: Outcomes;
  rates: RatesState;
  onRetry: () => void;
  /** Workouts on matched days: `undefined` while loading, `null` on failure. */
  sessions: SessionOutcome[] | null | undefined;
  /** Daily load bands, read only for the load tab. */
  loads: ReturnType<typeof classifyDailyLoads> | null | undefined;
  recovery: Recovery;
  /** Whether comparisons are expanded. */
  analysis: boolean;
  mode: Mode;
  onAnalysis: (open: boolean) => void;
  onMode: (mode: Mode) => void;
  onRetrySessions: () => void;
  onRetryLoads: () => void;
}) {
  const { horizon } = report;
  const [details, setDetails] = useState(false);
  const byLoad = analysis && mode === "By load";
  const byIntensity = mode === "By intensity";
  const groups = analysis && sessions ? trainingSummary(report, sessions) : [];
  const loadSummary = byLoad && loads ? dailyLoadSummary(report, loads) : null;
  const chart =
    byLoad && loads && horizon === 1
      ? loadComparison(report, loads)
      : undefined;
  const counts = byLoad
    ? (loadSummary?.groups ?? [])
    : analysis && sessions
      ? workoutCountSummary(report, sessions)
      : [];
  const comparison = trainingHrvComparison(
    byIntensity ? groups : counts,
    horizon,
  );
  // Loading a six-week baseline in the optional analysis must not rewrite the report.
  const observations = useMemo(
    () =>
      reportObservations({
        report,
        sessions: sessions ?? undefined,
        scores: recovery.scores ?? undefined,
      }),
    [report, sessions, recovery.scores],
  );
  const observation = observations.find((item) => "sessions" in item);
  const pending =
    sessions === undefined ||
    recovery.loading ||
    rates === "loading" ||
    rates === "idle";
  const failed =
    sessions === null || recovery.scores === null || rates === "failed";
  const grouping = byIntensity
    ? "intensity"
    : byLoad
      ? "training load"
      : "workout count";
  return (
    <View style={s.section}>
      <Skeleton loading={pending} label="Preparing your report" variant="cards">
        <ReportPreview
          key={horizon}
          observations={observations}
          horizon={horizon}
        />
      </Skeleton>
      {!pending && (
        <FamiliarMornings
          matches={matches}
          nextDay={nextDay}
          sessions={sessions ?? []}
          scores={recovery.scores ?? undefined}
          notes={recovery.notes}
          renderDay={renderDay}
        />
      )}
      {failed && !analysis && (
        <Text style={s.note}>
          Some data couldn’t load. Open comparisons to retry.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: analysis }}
        onPress={() => onAnalysis(!analysis)}
        style={({ pressed }) => [s.action, pressed && { opacity: 0.65 }]}
      >
        <Text style={[s.title, { color: c.accentText }]}>
          {analysis ? "Hide comparisons" : "Explore comparisons"}
        </Text>
      </Pressable>
      {analysis && (
        <>
          {(report.hrv.count > 0 ||
            report.resting.count > 0 ||
            rates !== "ready" ||
            !!recovery.summary?.total) && (
            <Text style={s.title}>All matched days</Text>
          )}
          <OutcomePanel data={report} rates={rates} onRetry={onRetry} />
          <RecoveryPanel recovery={recovery} horizon={horizon} />
          <Text style={s.title}>Workouts on matched days</Text>
          <View style={s.tabs}>
            {(["By count", "By intensity", "By load"] as const).map((tab) => (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === tab }}
                onPress={() => {
                  if (tab !== mode) setDetails(false);
                  onMode(tab);
                }}
                style={[s.tab, mode === tab && s.selected]}
              >
                <Text
                  style={[
                    s.title,
                    { fontSize: 13, textAlign: "center" },
                    mode !== tab && { color: c.muted },
                  ]}
                >
                  {tab}
                </Text>
              </Pressable>
            ))}
          </View>
          {byLoad && (
            <Text style={s.note}>
              Relative to your previous 6 weeks of training.
            </Text>
          )}
          <Skeleton
            loading={
              sessions === undefined ||
              (byLoad && !!sessions && loads === undefined)
            }
            label={
              byLoad
                ? "Comparing daily loads"
                : "Loading workouts on matched days"
            }
            variant="cards"
          >
            {sessions === null ? (
              <Pressable accessibilityRole="button" onPress={onRetrySessions}>
                <Text style={s.note}>
                  Couldn’t load workouts. Tap to retry.
                </Text>
              </Pressable>
            ) : byLoad && loads === null ? (
              <Pressable accessibilityRole="button" onPress={onRetryLoads}>
                <Text style={s.note}>
                  Couldn’t load training history. Tap to retry.
                </Text>
              </Pressable>
            ) : sessions ? (
              <>
                {chart ? (
                  <HrvByLoad groups={chart} initiallyOpen />
                ) : comparison ? (
                  <Text
                    style={comparison.bars.length ? s.title : s.observation}
                  >
                    {comparison.text}
                  </Text>
                ) : (
                  <Text style={s.note}>
                    Not enough data to compare HRV by {grouping} yet.
                  </Text>
                )}
                {!chart && !!comparison?.bars.length && (
                  <View style={s.comparison}>
                    {comparison.bars.map(
                      ({ name, label, value, paired, extent, delta }) => {
                        const color = comparisonColors[name];
                        return (
                          <View
                            key={name}
                            accessible
                            accessibilityLabel={
                              label + ", " + paired + " days, " + value
                            }
                            style={{ gap: 6 }}
                          >
                            <View style={s.line}>
                              <Text style={[s.title, { color }]}>
                                {label}
                                <Text style={s.note}> · {paired} days</Text>
                              </Text>
                              <Text style={s.number}>{value}</Text>
                            </View>
                            <View style={s.track}>
                              <View
                                style={[
                                  s.bar,
                                  {
                                    backgroundColor: color,
                                    left: `${delta < 0 ? 50 - extent : 50}%`,
                                    width: `${extent}%`,
                                  },
                                ]}
                              />
                              <View style={s.zero} />
                            </View>
                          </View>
                        );
                      },
                    )}
                  </View>
                )}
                {!chart && loadSummary && loadSummary.estimated > 0 && (
                  <Text style={s.note}>Includes estimated swim loads.</Text>
                )}
                {byLoad && (
                  <RecoveryByLoad
                    summary={recovery.summary}
                    horizon={horizon}
                  />
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: details }}
                  onPress={() => setDetails(!details)}
                  style={({ pressed }) => [
                    s.action,
                    pressed && { opacity: 0.65 },
                  ]}
                >
                  <Text
                    style={[s.note, { color: c.accentText, fontWeight: "600" }]}
                  >
                    {details ? "Hide details" : "View details"}
                  </Text>
                </Pressable>
                {details && !byIntensity && (
                  <View style={s.group}>
                    {counts.length > 0 && (
                      <Text style={s.title}>Days with HRV comparisons</Text>
                    )}
                    {counts.map((g) => (
                      <View key={g.name} style={s.line}>
                        <Text style={s.note}>
                          {g.name === "No workouts found"
                            ? "No workout recorded"
                            : g.name}
                        </Text>
                        <Text style={s.note}>
                          {g.paired} of {count(g.days, "day")}
                        </Text>
                      </View>
                    ))}
                    {loadSummary && loadSummary.incomplete > 0 && (
                      <Text style={s.note}>
                        Incomplete load · {count(loadSummary.incomplete, "day")}
                      </Text>
                    )}
                    {loadSummary && loadSummary.insufficient > 0 && (
                      <Text style={s.note}>
                        Too little training history ·{" "}
                        {count(loadSummary.insufficient, "day")}
                      </Text>
                    )}
                  </View>
                )}
                {byIntensity &&
                  details &&
                  groups.map((g) => {
                    const highlighted =
                      observation?.name === g.name ? observation.metric : null;
                    const color =
                      g.name === "Easy"
                        ? c.easier
                        : g.name === "Hard"
                          ? c.accentText
                          : c.text;
                    const label =
                      g.name === "Unclassified"
                        ? "Days with unclear intensity"
                        : g.name === "No workouts found"
                          ? "No workout recorded"
                          : g.name === "Mixed"
                            ? "Mixed intensity"
                            : averageZoneLabel(g.name);
                    const delta =
                      g.mean === null ? null : Number(g.mean.toFixed(1));
                    const unknown = g.name === "Unclassified";
                    if (!g.days && !g.rated && unknown) return null;
                    return (
                      <View key={g.name} style={s.group}>
                        <View style={s.line}>
                          <Text style={[s.title, { color, flexShrink: 1 }]}>
                            {label}
                          </Text>
                          <Text style={s.note}>
                            {g.sessions && !unknown
                              ? count(g.sessions, "workout")
                              : count(g.days, "day")}
                            {g.estimated > 0
                              ? " · " + g.estimated + " estimated"
                              : ""}
                          </Text>
                        </View>
                        {g.rated > 0 && (
                          <>
                            {highlighted !== "satisfied" && (
                              <Text style={s.note}>
                                Satisfied · {g.satisfied} of {g.rated}{" "}
                                {g.rated === 1 ? "check-in" : "check-ins"}
                              </Text>
                            )}
                            {highlighted !== "harder" && (
                              <Text style={s.note}>
                                Harder than expected · {g.harder} of {g.rated}
                              </Text>
                            )}
                          </>
                        )}
                        {delta !== null && (
                          <View style={s.line}>
                            <Text style={s.note}>
                              {horizon === 1
                                ? "HRV next morning"
                                : "HRV after " + horizon + " days"}{" "}
                              · {count(g.paired, "day")}
                            </Text>
                            <Text style={s.number}>
                              {(delta > 0 ? "+" : "") + delta + " ms"}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
              </>
            ) : null}
          </Skeleton>
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 14,
    backgroundColor: c.background,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 11,
    paddingHorizontal: 4,
  },
  selected: { backgroundColor: c.secondaryAction },
  comparison: {
    gap: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: c.background,
  },
  track: { height: 6, borderRadius: 3, backgroundColor: c.tileEdge },
  bar: { position: "absolute", height: 6, borderRadius: 3 },
  zero: {
    position: "absolute",
    left: "50%",
    marginLeft: -0.5,
    top: -3,
    height: 12,
    width: 1,
    backgroundColor: c.muted,
  },
  observation: { fontSize: 15, lineHeight: 22, color: c.text, marginBottom: 3 },
  section: {
    gap: 9,
    paddingTop: 12,
    borderTopColor: c.tileEdge,
    borderTopWidth: 1,
  },
  group: {
    gap: 7,
    padding: 12,
    backgroundColor: c.background,
    borderRadius: 12,
  },
  action: { minHeight: 44, justifyContent: "center" },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
  title: { fontSize: 15, fontWeight: "700", color: c.text },
  note: { fontSize: 13, lineHeight: 18, color: c.muted },
  number: {
    fontSize: 13,
    color: c.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
