import { Skeleton } from "../Skeleton";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { subscribeZones, zoneRevision } from "../health/zoneStore";
import { standard, swimFallback } from "../health/intensity";
import type { MissingIntensity } from "../health/workouts";
import {
  missingByReason,
  trainingSummary,
  type SessionOutcome,
} from "./trainingSummary";
import type { Horizon, Outcomes } from "./outcomes";

const reasons: Record<MissingIntensity, [string, string]> = {
  zones: [
    "Zones not set",
    "Open the workout and choose Zones to set limits for that sport.",
  ],
  settings: ["Zone settings unavailable", "Unlock your iPhone and retry."],
  noHR: [
    "No usable heart rate readings",
    "Check Heart Rate access in Apple Health. A workout can have an average without linked readings.",
  ],
  heartRead: [
    "Heart rate read failed",
    "Unlock your iPhone and refresh Apple Health data.",
  ],
  intervals: [
    "No continuous readings",
    `No consecutive active readings within ${standard.gap} seconds, or ${swimFallback.gap} seconds for swims.`,
  ],
  coverage: [
    "Low HR coverage",
    `Minimum coverage is ${standard.minimum * 100}% for most workouts and ${swimFallback.minimum * 100}% for swims.`,
  ],
  duration: [
    "Inconsistent duration",
    "The recorded duration is invalid or shorter than the measured time.",
  ],
  cutoff: [
    "Workout still in progress at cutoff",
    "The workout ended after the period being analysed.",
  ],
};
const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function count(n: number, noun: string) {
  return n + " " + noun + (n === 1 ? "" : "s");
}

function DataQuality({ sessions }: { sessions: SessionOutcome[] }) {
  const [open, setOpen] = useState(false);
  const [selected, select] = useState<MissingIntensity | null>(null);
  const issues = missingByReason(sessions);
  const estimated = sessions.filter((session) => session.estimated).length;
  if (!issues.length && !estimated) return null;
  const missing = issues.reduce((n, [, items]) => n + items.length, 0);
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        style={s.action}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <Text style={s.note}>Data quality</Text>
        <Text style={[s.number, { color: c.accentText }]}>
          {open ? "−" : "+"}
        </Text>
      </Pressable>
      {open && estimated > 0 && (
        <Text style={s.note}>
          Estimated intensity · {count(estimated, "swim")}
        </Text>
      )}
      {open && missing > 0 && (
        <Text style={s.note}>
          {missing} of {sessions.length} workouts without intensity
        </Text>
      )}
      {open &&
        issues.map(([issue, items]) => {
          const shown = selected === issue;
          const [label, help] = reasons[issue];
          const sports = [...new Set(items.map((item) => item.activity))];
          return (
            <View key={issue} style={s.reason}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: shown }}
                onPress={() => select(shown ? null : issue)}
                style={s.action}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.number}>{label}</Text>
                  <Text style={s.note}>{sports.join(" · ")}</Text>
                </View>
                <Text style={s.title}>
                  {items.length} {shown ? "−" : "+"}
                </Text>
              </Pressable>
              {shown && (
                <>
                  <Text style={s.note}>{help}</Text>
                  {items.map((item) => (
                    <Text key={item.id} style={s.note}>
                      {dateTime.format(item.start)} · {item.activity}
                      {item.coverage !== undefined
                        ? " · " + Math.floor(100 * item.coverage) + "%"
                        : ""}
                    </Text>
                  ))}
                </>
              )}
            </View>
          );
        })}
    </View>
  );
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
            <DataQuality sessions={sessions} />
          </>
        ) : null}
      </Skeleton>
    </View>
  );
}
const s = StyleSheet.create({
  action: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  reason: {
    borderTopColor: c.tileEdge,
    borderTopWidth: 1,
    paddingVertical: 8,
    gap: 6,
  },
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
