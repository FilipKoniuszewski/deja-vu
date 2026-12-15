import { Skeleton } from "../Skeleton";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { subscribeZones, zoneRevision } from "../health/zoneStore";
import { trainingSummary, type SessionOutcome } from "./trainingSummary";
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
  return (
    <View style={s.section}>
      <Text style={s.title}>Workouts on matched days</Text>
      <Skeleton
        loading={sessions === undefined}
        label="Loading workouts on matched days"
        variant="cards"
      >
        {sessions === null ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => retry((v) => v + 1)}
          >
            <Text style={s.note}>Couldn’t load workouts. Tap to retry.</Text>
          </Pressable>
        ) : sessions ? (
          <>
            {groups.map((g) => {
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
              const delta = g.mean === null ? null : Number(g.mean.toFixed(1));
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
                      <Text style={s.note}>
                        Satisfied · {g.satisfied} of {g.rated}{" "}
                        {g.rated === 1 ? "check-in" : "check-ins"}
                      </Text>
                      <Text style={s.note}>
                        Harder than expected · {g.harder} of {g.rated}
                      </Text>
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
