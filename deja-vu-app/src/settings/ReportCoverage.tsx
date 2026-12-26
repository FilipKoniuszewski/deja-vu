import { ReplayCheck } from "./ReplayCheck";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { readMorning, readFeedback } from "../checkin/store";
import { colors as c } from "../colors";
import {
  minimumRatedDays,
  minimumRatedSessions,
} from "../recall/trainingSummary";
import { readCoverage } from "./coverage";

type Result = Awaited<ReturnType<typeof readCoverage>>;
type Sport = NonNullable<Result["training"]>["activities"][number];
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function row(label: string, value: number | string) {
  return (
    <View style={s.row} accessible>
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value}</Text>
    </View>
  );
}

function sportCard(sport: Sport) {
  const { activity, paired, comparisons } = sport;
  return (
    <View key={activity} style={s.card}>
      <Text accessibilityRole="header" style={s.title}>
        {activity}
      </Text>
      {row("Rated / recorded", sport.rated + " / " + sport.total)}
      {row("Complete workouts", paired.sessions)}
      {row("Distinct days", paired.days)}
      {paired.sessions > 0 &&
        comparisons.map(({ label, target, other }) => (
          <View key={label} accessible style={s.split}>
            <Text style={s.label}>{label}</Text>
            <Text style={s.hint}>
              Workouts {target.sessions} vs {other.sessions} · Days{" "}
              {target.days} vs {other.days}
            </Text>
            {target.enough && other.enough && (
              <Text style={s.met}>Minimum count met</Text>
            )}
          </View>
        ))}
    </View>
  );
}

function results({ start, last, saved, notes, eligible, training }: Result) {
  const available = training?.activities
    .flatMap((a) => a.comparisons)
    .filter((x) => x.target.enough && x.other.enough).length;
  return (
    <>
      <Text style={s.hint}>
        {date.format(start)} – {date.format(last)}
        {"\n"}Only on this device · Today excluded
      </Text>
      <View style={s.card}>
        {row("Saved check-ins", saved)}
        {row("With a note", notes)}
        {row("Saved and last edited by noon", eligible)}
      </View>
      {!training || !training.total ? (
        <Text style={s.hint}>
          {training
            ? "No workouts visible. Check Apple Health access if you expected records."
            : "Couldn’t read Apple Health workouts. Check access and try again."}
        </Text>
      ) : (
        <>
          <View style={s.card}>
            {row("Recorded workouts", training.total)}
            {row("Possible duplicate groups", training.possibleDuplicateGroups)}
            <Text style={s.hint}>
              Each group has separate records for the same sport with identical
              start and end times. All records still count.
            </Text>
            {row("Difficulty and satisfaction rated", training.rated)}
            {row("Complete workouts", training.paired.sessions)}
            {row("Distinct days", training.paired.days)}
            <Text style={s.hint}>
              A complete workout has a same-day check-in by noon, last edited
              before the start, and both ratings recorded after the workout.
            </Text>
          </View>
          <Text accessibilityRole="header" style={s.title}>
            Potential comparisons · {available}
          </Text>
          <Text style={s.hint}>
            Within each sport, compare the scores shown with all other scores
            for that question. Both groups need at least {minimumRatedSessions}{" "}
            complete workouts across {minimumRatedDays} days each. This checks
            counts only. Duration and intensity may differ.
          </Text>
          {training.activities.map(sportCard)}
        </>
      )}
    </>
  );
}

export function ReportCoverage() {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<Result | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    readCoverage(Date.now(), signal, {
      morning: readMorning,
      feedback: readFeedback,
      workouts: async (start, end, signal) => {
        const { workoutSummaries } = await import("../health/workouts");
        return workoutSummaries(start, end, signal);
      },
    }).then(
      (data) => {
        if (!signal.aborted) setResult(data);
      },
      () => {
        if (!signal.aborted) setResult(null);
      },
    );
    return () => controller.abort();
  }, [attempt]);
  if (result === undefined)
    return (
      <View style={s.card}>
        <ActivityIndicator color={c.easier} />
        <Text style={s.hint}>Checking local history…</Text>
      </View>
    );
  return (
    <View style={{ gap: 16 }}>
      <ReplayCheck key={attempt} />
      {result ? (
        results(result)
      ) : (
        <Text style={s.hint}>
          Couldn’t read local history. Unlock your device and try again.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        style={s.refresh}
        onPress={() => {
          setResult(undefined);
          retry((n) => n + 1);
        }}
      >
        <Text style={s.value}>Refresh coverage</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: c.panel, borderRadius: 18, padding: 16, gap: 12 },
  title: { color: c.text, fontSize: 19, fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap",
  },
  label: { color: c.text, fontSize: 16, flexShrink: 1 },
  value: {
    color: c.easier,
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  hint: { color: c.muted, fontSize: 15 },
  split: {
    gap: 4,
    paddingTop: 10,
    borderTopColor: c.tileEdge,
    borderTopWidth: 1,
  },
  met: { color: c.improved, fontSize: 14, fontWeight: "600" },
  refresh: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
