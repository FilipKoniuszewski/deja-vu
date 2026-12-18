import { Chevron } from "../Chevron";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";

import { Skeleton } from "../Skeleton";
import type { Outcomes, Horizon } from "./outcomes";
import {
  readReportMornings,
  recoverySummary,
  restedText,
  type Loads,
} from "./recovery";

type Props = {
  matches: readonly { date: number }[];
  reference: number;
  report: Outcomes;
  loads?: Loads;
};

export function useRecovery({ matches, reference, report, loads }: Props) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    matches: Props["matches"];
    reference: number;
    data: Awaited<ReturnType<typeof readReportMornings>> | null;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    readReportMornings(matches, reference, signal)
      .then((data) => {
        if (!signal.aborted) setResult({ matches, reference, data });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ matches, reference, data: null });
      });
    return () => controller.abort();
  }, [matches, reference, attempt]);
  const data =
    result?.matches === matches && result.reference === reference
      ? result.data
      : undefined;
  const scores = data && data.scores;
  const summary = useMemo(
    () => (scores ? recoverySummary(report, scores, loads) : null),
    [report, scores, loads],
  );
  return {
    scores,
    notes: data?.notes,
    summary,
    loading: scores === undefined,
    onRetry: () => {
      setResult(undefined);
      retry((v) => v + 1);
    },
  };
}
export type Recovery = ReturnType<typeof useRecovery>;
/** How rested the athlete felt after matched mornings. Leads with a sentence from three pairs and expands to all four ratings. */
export function RecoveryPanel({
  recovery: { summary, loading, onRetry },
  horizon,
}: {
  recovery: Recovery;
  horizon: Horizon;
}) {
  const [open, setOpen] = useState(false);
  if (summary?.total === 0) return null;
  const text = summary && restedText(summary.rested, horizon);
  const when = horizon === 1 ? "next morning" : horizon + " days later";
  return (
    <View style={s.section}>
      <Skeleton loading={loading} label="Loading morning check-ins">
        {summary ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              style={s.row}
              onPress={() => setOpen(!open)}
            >
              <Text style={s.title}>How you felt</Text>
              <Chevron expanded={open} />
            </Pressable>
            {text ? (
              <Text style={s.body}>{text}</Text>
            ) : (
              <Text style={s.note}>
                {summary.total === 1
                  ? "1 comparison"
                  : summary.total + " comparisons"}{" "}
                · {when}
              </Text>
            )}
            {open && (
              <View style={s.details}>
                {text && (
                  <Text style={s.note}>
                    {summary.total}{" "}
                    {summary.total === 1 ? "morning pair" : "morning pairs"} ·{" "}
                    {when}
                  </Text>
                )}
                {summary.metrics.map(
                  ({ metric, label, lowerIsBetter, better, same, worse }) => (
                    <View key={metric} style={s.item}>
                      <Text style={s.title}>{label}</Text>
                      <Text style={s.note}>
                        {lowerIsBetter ? "Less" : "More"} {better} · Same {same}{" "}
                        · {lowerIsBetter ? "More" : "Less"} {worse}
                      </Text>
                    </View>
                  ),
                )}
              </View>
            )}
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={onRetry}>
            <Text style={s.note}>
              Couldn’t read morning check-ins. Tap to retry.
            </Text>
          </Pressable>
        )}
      </Skeleton>
    </View>
  );
}
const s = StyleSheet.create({
  section: {
    borderBottomWidth: 1,
    borderBottomColor: c.tileEdge,
    paddingBottom: 12,
  },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 15, fontWeight: "700", color: c.text, flexShrink: 1 },
  body: { fontSize: 15, lineHeight: 22, color: c.text },
  note: { fontSize: 13, lineHeight: 19, color: c.muted },
  details: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: c.background,
    marginTop: 5,
  },
  item: { gap: 3, marginTop: 10 },
});

export function RecoveryByLoad({
  summary,
  horizon,
}: {
  summary: Recovery["summary"];
  horizon: Horizon;
}) {
  if (!summary?.byLoad.length) return null;
  return (
    <View style={s.details}>
      <Text style={s.title}>
        Feeling rested{" "}
        {horizon === 1 ? "the next morning" : horizon + " days later"}
      </Text>
      {summary.byLoad.map(({ name, better, same, worse, total }) => (
        <View style={s.item} key={name}>
          <Text style={s.body}>
            {name === "No workouts found" ? "No workout recorded" : name} ·{" "}
            {total} pairs
          </Text>
          <Text style={s.note}>
            More {better} · Same {same} · Less {worse}
          </Text>
        </View>
      ))}
    </View>
  );
}
