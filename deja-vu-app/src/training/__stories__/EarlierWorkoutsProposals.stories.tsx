import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chevron } from "../../Chevron";
import { colors as c } from "../../colors";
import { dailyCard } from "../../dailyCard";
import { StoryStep } from "../../StoryStep";
import { shiftDay } from "../../health/dayNavigation";
import { unbroken } from "../../health/formatWorkout";
import { MorningExplorer } from "../../recall/MorningExplorer";
import { MatchedWorkoutList } from "../../recall/SimilarMornings";
import { workouts } from "../../recall/__stories__/fixtures";
import { outcomes } from "../../recall/outcomes";
import { s as shared } from "../shared";

const meta = {
  title: "Proposals/Earlier workouts",
  tags: ["!autodocs"],
  parameters: { page: true },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// Fictional runs like today's. Storybook's clock is 12 June 2026.
type Run = {
  start: number;
  duration: string;
  details: string;
  rating?: string;
  note?: string;
  hrv: [number, number] | null;
  energy?: [number, number];
};
const at = (y: number, m: number, d: number) => +new Date(y, m - 1, d, 6, 54);
const runs: Run[] = [
  {
    start: at(2026, 5, 16),
    duration: "38 min 57 s",
    details: "7.40 km · 5:16 /km · 125 bpm avg",
    rating: "As expected · Satisfied",
    note: "Windy on the way back.",
    hrv: [49, 61],
    energy: [3, 4],
  },
  {
    start: at(2026, 4, 18),
    duration: "40 min 16 s",
    details: "7.65 km · 5:16 /km · 125 bpm avg",
    rating: "As expected · Satisfied",
    hrv: null,
  },
  {
    start: at(2026, 3, 14),
    duration: "38 min 15 s",
    details: "7.27 km · 5:16 /km · 125 bpm avg",
    hrv: [56, 51],
  },
  {
    start: at(2025, 12, 27),
    duration: "38 min 9 s",
    details: "7.25 km · 5:16 /km · 125 bpm avg",
    hrv: [64, 63],
  },
  {
    start: at(2025, 11, 29),
    duration: "39 min 26 s",
    details: "7.49 km · 5:16 /km · 125 bpm avg",
    hrv: [68, 69],
  },
];

const thisYear = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});
// Same date style as Similar mornings: the year only when it differs.
const day = (t: number) =>
  thisYear.format(t) +
  (new Date(t).getFullYear() === 2026 ? "" : " " + new Date(t).getFullYear());
const sign = (n: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n);

/** The sheet around the list: heading, heart rate sentence and button. */
function Sheet({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}) {
  return (
    <View style={s.screen}>
      <View style={s.topBar}>
        <Text style={[dailyCard.kicker, s.grow]}>DÉJÀ VU</Text>
        <Text style={s.strong}>Done</Text>
      </View>
      <ScrollView style={s.grow} contentContainerStyle={s.content}>
        <View>
          <Text style={s.heading}>Runs like this</Text>
          <Text style={s.caption}>Similar duration and pace · past year</Text>
        </View>
        <Text style={s.caption}>
          Same average HR as all 5 earlier runs,{" "}
          <Text style={s.bold}>125 bpm</Text>.
        </Text>
        <View style={shared.button}>
          <Text style={shared.buttonText}>Hide runs</Text>
          <Chevron expanded color={c.background} />
        </View>
        <Text style={s.caption}>{caption}</Text>
        {children}
      </ScrollView>
    </View>
  );
}

// A · Each run is a tile like a workout under Workout details in Similar
// mornings: panel, accent edge, title with the duration on the right.
function Tiles() {
  return (
    <Sheet caption="Newest first · workout morning → next morning">
      <View style={s.tiles}>
        {runs.map((r) => (
          <View key={r.start} style={s.tile}>
            <View style={s.line}>
              <Text style={s.title}>
                {day(r.start)} · {clock.format(r.start)}
              </Text>
              <Text style={s.title}>{unbroken(r.duration)}</Text>
            </View>
            <Text style={s.note}>{r.details}</Text>
            {r.rating && <Text style={s.note}>{r.rating}</Text>}
            {r.note && <Text style={s.quote}>“{r.note}”</Text>}
            {(r.hrv || r.energy) && (
              <View style={s.after}>
                <Text style={[s.caption, s.grow]}>Next morning</Text>
                <Text style={s.figure}>
                  {[
                    r.hrv && "HRV " + r.hrv[0] + " → " + r.hrv[1] + "\u00a0ms",
                    r.energy &&
                      "Energy " + r.energy[0] + " → " + r.energy[1] + "/5",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
            )}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

// B · Each run is a row like a day in Similar mornings and opens into the
// same morning, workout and next morning timeline.
function Rows({
  initial = null,
  all = false,
}: {
  initial?: number | null;
  /** Every run open: a plain header over its timeline, nothing to tap. */
  all?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(initial);
  return (
    <Sheet caption="Newest first · HRV change by the next morning">
      <View>
        {runs.map((r) => {
          const expanded = all || open === r.start;
          const change = r.hrv && sign(r.hrv[1] - r.hrv[0]) + "\u00a0ms";
          return (
            <View key={r.start} style={s.item}>
              {all ? (
                <View style={s.head}>
                  <Text style={[s.strong, s.grow]}>
                    {day(r.start)} · {clock.format(r.start)}
                  </Text>
                  <Text
                    accessibilityLabel={"Next HRV, " + (change ?? "no reading")}
                    style={[s.value, !change && s.muted]}
                  >
                    {change ?? "–"}
                  </Text>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setOpen(expanded ? null : r.start)}
                  style={s.entry}
                >
                  <View style={[s.grow, s.stack]}>
                    <Text style={s.strong}>
                      {day(r.start)} · {clock.format(r.start)}
                    </Text>
                    <Text style={s.body}>
                      {unbroken(r.duration)}{" "}
                      <Text style={s.muted}>
                        · {unbroken(r.details.split(" · ")[0])}
                      </Text>
                    </Text>
                    {!expanded && r.note && (
                      <Text numberOfLines={1} style={s.blue}>
                        “{r.note}”
                      </Text>
                    )}
                  </View>
                  <Text
                    accessibilityLabel={"Next HRV, " + (change ?? "no reading")}
                    style={[s.value, !change && s.muted]}
                  >
                    {change ?? "–"}
                  </Text>
                  <Chevron expanded={expanded} />
                </Pressable>
              )}
              {expanded && (
                <View style={s.detail}>
                  <StoryStep
                    label="Morning"
                    color={c.easier}
                    detail={
                      r.hrv ? "HRV\u00a0" + r.hrv[0] + "\u00a0ms" : undefined
                    }
                  >
                    <Text style={r.energy ? s.body : s.meta}>
                      {r.energy
                        ? "Energy " + r.energy[0] + "/5"
                        : "No check-in"}
                    </Text>
                  </StoryStep>
                  <StoryStep
                    label="Run"
                    color={c.accentText}
                    detail={unbroken(r.duration)}
                    last={!r.hrv && !r.energy}
                  >
                    <Text style={s.body}>{r.details}</Text>
                    <Text style={r.rating ? s.body : s.meta}>
                      {r.rating ?? "Not rated"}
                    </Text>
                    {r.note && <Text style={s.body}>“{r.note}”</Text>}
                  </StoryStep>
                  {(r.hrv || r.energy) && (
                    <StoryStep
                      label="Next morning"
                      color={c.fitness}
                      detail={day(shiftDay(r.start, 1))}
                      last
                    >
                      {r.hrv && (
                        <Text style={s.body}>
                          HRV {r.hrv[0]} → {r.hrv[1]} ms
                        </Text>
                      )}
                      {r.energy && (
                        <Text style={s.body}>Energy {r.energy[1]}/5</Text>
                      )}
                    </StoryStep>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

// The look both proposals borrow from: Similar mornings with Workout details.
const june8 = +new Date(2026, 5, 8);
const match = {
  date: june8,
  sleep: 398,
  hrv: 61,
  resting: 49,
  nextHrv: 65,
  nextResting: 48,
  workouts: [
    { sport: "Cycling", seconds: 5400, intensity: "Hard" },
    { sport: "Running", seconds: 1800 },
  ],
};
function Reference() {
  return (
    <MorningExplorer
      days={[match]}
      reference={{ date: +new Date(2026, 5, 12), minutes: 411, hrv: 63 }}
      today
      report={outcomes(
        [match],
        [
          { date: june8, hrv: 61, resting: 49 },
          { date: shiftDay(june8, 1), hrv: 65, resting: 48 },
        ],
        +new Date(2026, 5, 12),
        1,
      )}
      failed={false}
      loading={false}
      available={1}
      retry={() => {}}
      close={() => {}}
      details={() => (
        <MatchedWorkoutList
          sessions={workouts}
          failed={false}
          onRetry={() => {}}
        />
      )}
    />
  );
}

export const Now: Story = {
  name: "0 · Similar mornings, Workout details",
  render: () => <Reference />,
};
export const A: Story = {
  name: "A · Tiles like Workout details",
  render: () => <Tiles />,
};
export const B: Story = {
  name: "B · Rows like Similar mornings",
  render: () => <Rows />,
};
export const BAll: Story = {
  name: "B · All open",
  render: () => <Rows all />,
};
export const BOpen: Story = {
  name: "B · One run open",
  render: () => <Rows initial={runs[0].start} />,
};

const s = StyleSheet.create({
  screen: { flex: 1, paddingTop: 10, backgroundColor: c.background },
  topBar: {
    minHeight: 52,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  content: { gap: 12, paddingHorizontal: 20, paddingBottom: 40 },
  grow: { flex: 1 },
  stack: { gap: 4 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: c.text },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: c.text },
  body: { fontSize: 15, lineHeight: 21, color: c.text },
  meta: { fontSize: 14, lineHeight: 20, color: c.muted },
  caption: { fontSize: 13, lineHeight: 19, color: c.muted },
  bold: { color: c.text, fontWeight: "700" },
  muted: { color: c.muted },
  blue: { fontSize: 14, lineHeight: 20, color: c.easier },
  // A, matching MatchedWorkoutList's session tile.
  tiles: { gap: 8 },
  tile: {
    backgroundColor: c.panel,
    borderRadius: 12,
    padding: 12,
    gap: 5,
    borderLeftWidth: 2,
    borderLeftColor: c.accent,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
  title: { color: c.text, fontWeight: "700", fontSize: 15 },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
  quote: { color: c.fitness, fontSize: 14, lineHeight: 20 },
  after: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tileEdge,
  },
  figure: {
    color: c.text,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  // B, matching MorningExplorer's rows and detail.
  item: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  // Same 14 pt above as a row; 10 pt to the card keeps the date with it.
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 14,
    paddingBottom: 10,
  },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
  value: {
    color: c.text,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "right",
    minWidth: 64,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  detail: {
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
});
