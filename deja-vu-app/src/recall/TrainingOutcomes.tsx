import { dailyLoadSummary, type classifyDailyLoads } from "./dailyLoad";
import { Skeleton } from "../Skeleton";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { subscribeZones, zoneRevision } from "../health/zoneStore";
import {
  trainingHrvComparison,
  workoutCountSummary,
  minimumPairedDays,
  workoutObservation,
  trainingSummary,
  type SessionOutcome,
} from "./trainingSummary";
import type { Horizon, Outcomes } from "./outcomes";

function count(n: number, noun: string) {
  return n + " " + noun + (n === 1 ? "" : "s");
}

export function TrainingOutcomes({
  matches,
  report,
  horizon,
}: {
  matches: readonly { date: number }[];
  report: Outcomes;
  horizon: Horizon;
}) {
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

  const groups = sessions ? trainingSummary(report, sessions) : [];
  const observation = workoutObservation(groups);
  const [details, setDetails] = useState(false);
  const [mode, setMode] = useState<"By count" | "By intensity" | "By load">(
    "By count",
  );
  const byLoad = mode === "By load";
  const byIntensity = mode === "By intensity";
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
  const loadSummary = byLoad && loads ? dailyLoadSummary(report, loads) : null;
  const counts = byLoad
    ? (loadSummary?.groups ?? [])
    : sessions
      ? workoutCountSummary(report, sessions)
      : [];
  const comparison = trainingHrvComparison(
    byIntensity ? groups : counts,
    horizon,
  );
  const sparse = counts.filter((g) => g.paired < minimumPairedDays);
  return (
    <View style={s.section}>
      <Text style={s.title}>Workouts on matched days</Text>
      <View style={s.tabs}>
        {(["By count", "By intensity", "By load"] as const).map((tab) => (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === tab }}
            onPress={() => setMode(tab)}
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
          Each day’s total compared with your training days in the previous 6
          weeks.
        </Text>
      )}
      <Skeleton
        loading={
          sessions === undefined ||
          (byLoad && !!sessions && loads === undefined)
        }
        label={
          byLoad ? "Comparing daily loads" : "Loading workouts on matched days"
        }
        variant="cards"
      >
        {sessions === null ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => retry((v) => v + 1)}
          >
            <Text style={s.note}>Couldn’t load workouts. Tap to retry.</Text>
          </Pressable>
        ) : byLoad && loads === null ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setLoadResult(undefined)}
          >
            <Text style={s.note}>
              Couldn’t load training history. Tap to retry.
            </Text>
          </Pressable>
        ) : sessions ? (
          <>
            {comparison && <Text style={s.observation}>{comparison.text}</Text>}
            {!!comparison?.bars.length && (
              <View style={s.comparison}>
                {comparison.bars.map(
                  ({ name, label, value, paired, extent, delta }) => {
                    const color =
                      name === "Easy" ||
                      name === "1 workout" ||
                      name === "Low load"
                        ? c.easier
                        : name === "Hard" || name === "High load"
                          ? c.accentText
                          : name === "Moderate" ||
                              name === "2+ workouts" ||
                              name === "Typical load"
                            ? c.fitness
                            : c.muted;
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
            {!byIntensity && sparse.length > 0 && (
              <View style={s.group}>
                {sparse.map((g) => (
                  <View key={g.name} style={s.line}>
                    <Text style={s.note}>
                      {g.name === "No workouts found"
                        ? "No workout recorded"
                        : g.name}
                    </Text>
                    <Text style={s.note}>
                      {g.paired === g.days
                        ? count(g.days, "day")
                        : g.paired + " of " + count(g.days, "day")}
                    </Text>
                  </View>
                ))}
                <Text style={s.note}>
                  Each group needs {minimumPairedDays} days with paired HRV
                  readings.
                </Text>
              </View>
            )}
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
            {loadSummary && loadSummary.estimated > 0 && (
              <Text style={s.note}>Includes estimated swim loads.</Text>
            )}
            {observation && (
              <Text style={s.observation}>{observation.text}</Text>
            )}
            {byIntensity && !!comparison?.bars.length && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: details }}
                onPress={() => setDetails(!details)}
                style={[s.line, { minHeight: 44, flexWrap: "nowrap" }]}
              >
                <Text style={s.note}>All workout groups</Text>
                <Text style={[s.title, { color: c.accentText }]}>
                  {details ? "−" : "+"}
                </Text>
              </Pressable>
            )}
            {byIntensity &&
              (!comparison?.bars.length || details) &&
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
                        : g.name;
                const delta =
                  g.mean === null ? null : Number(g.mean.toFixed(1));
                const unknown = g.name === "Unclassified";
                if (!g.days && !g.rated && unknown) return null;
                return (
                  <View key={g.name} style={s.group}>
                    <View style={s.line}>
                      <Text style={[s.title, { color }]}>{label}</Text>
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
                    {g.days > 0 && (
                      <View style={s.line}>
                        <Text style={s.note}>
                          {horizon === 1
                            ? "HRV next morning"
                            : "HRV after " + horizon + " days"}{" "}
                          · {count(g.paired, "day")}
                        </Text>
                        <Text style={s.number}>
                          {delta === null
                            ? "No data"
                            : (delta > 0 ? "+" : "") + delta + " ms"}
                        </Text>
                      </View>
                    )}
                    {!g.days && (
                      <Text style={s.note}>
                        HRV counted with the full day’s workouts.
                      </Text>
                    )}
                  </View>
                );
              })}
          </>
        ) : null}
      </Skeleton>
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
