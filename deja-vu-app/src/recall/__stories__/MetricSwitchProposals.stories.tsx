import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chevron } from "../../Chevron";
import { colors as c } from "../../colors";
import { dailyCard } from "../../dailyCard";
import { Face } from "../../checkin/WorkoutCheckIn";
import type { Satisfaction } from "../../checkin/workout";
import { shiftDay } from "../../health/dayNavigation";
import {
  shortActivity,
  unbroken,
  workoutDuration,
} from "../../health/formatWorkout";
import { MorningExplorer } from "../MorningExplorer";
import type { ExplorerDay as Day } from "../explorerDays";
import { outcomes } from "../outcomes";

const meta = {
  title: "Proposals/Similar mornings metric switch",
  tags: ["!autodocs"],
  parameters: { page: true },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// Fictional matches. Storybook's clock is 12 June 2026.
const june = (day: number) => +new Date(2026, 5, day);
const days: Day[] = [
  {
    date: june(8),
    sleep: 398,
    hrv: 61,
    resting: 49,
    nextHrv: 65,
    nextResting: 48,
    energy: 2,
    nextEnergy: 3,
    note: "Heavy legs. Not sure how the hills will feel.",
    workouts: [
      { sport: "Cycling", seconds: 75 * 60, satisfaction: "Satisfied" },
    ],
  },
  {
    date: june(6),
    sleep: 412,
    hrv: 64,
    resting: 51,
    nextHrv: 60,
    nextResting: 52,
    energy: 3,
    nextEnergy: 4,
    workouts: [
      { sport: "Swimming", seconds: 30 * 60, satisfaction: "Satisfied" },
      { sport: "Running", seconds: 40 * 60, satisfaction: "Neutral" },
    ],
  },
  {
    date: june(3),
    sleep: 405,
    hrv: 59,
    resting: 50,
    nextHrv: null,
    nextResting: 53,
    energy: 2,
    nextEnergy: 2,
    note: "Legs still tired from yesterday.",
    workouts: [
      {
        sport: "Traditional strength training",
        seconds: 83 * 60,
        satisfaction: "Disappointed",
      },
    ],
  },
  {
    date: june(1),
    sleep: 420,
    hrv: 63,
    resting: null,
    nextHrv: 63,
    nextResting: null,
    workouts: [],
  },
  {
    date: june(-2),
    sleep: 396,
    hrv: 65,
    resting: 48,
    nextHrv: 59,
    nextResting: 50,
    energy: 2,
    nextEnergy: 3,
    workouts: [{ sport: "Cycling", seconds: 90 * 60 }],
  },
  {
    date: june(-5),
    sleep: 415,
    hrv: 60,
    resting: 50,
    nextHrv: 62,
    nextResting: null,
    workouts: [{ sport: "Running", seconds: 35 * 60, satisfaction: "Neutral" }],
  },
];
const reference = { date: june(12), minutes: 411, hrv: 63 };
const report = outcomes(
  days,
  days.flatMap((d) => [
    { date: d.date, hrv: d.hrv, resting: d.resting },
    { date: shiftDay(d.date, 1), hrv: d.nextHrv, resting: d.nextResting },
  ]),
  reference.date,
  1,
);

type Metric = "Next HRV" | "Next energy" | "Satisfaction";
const metrics: Metric[] = ["Next HRV", "Next energy", "Satisfaction"];
const explain: Record<Metric, string> = {
  "Next HRV": "Change from that morning",
  "Next energy": "Check-in the following morning",
  Satisfaction: "Your rating of each workout",
};
const palette: Record<string, string> = {
  Cycling: c.easier,
  Swimming: c.fitness,
  Running: c.improved,
};
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const time = (seconds: number) => unbroken(workoutDuration(seconds));
const sign = (n: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n);
const hrv = (d: Day) =>
  d.nextHrv == null ? null : sign(d.nextHrv - d.hrv) + "\u00a0ms";
const energy = (d: Day) => (d.nextEnergy == null ? null : d.nextEnergy + "/5");

function Screen({ children }: { children: ReactNode }) {
  return (
    <View style={s.screen}>
      <View style={s.topBar}>
        <Text style={[dailyCard.kicker, s.grow]}>DÉJÀ VU</Text>
        <Text style={s.strong}>Done</Text>
      </View>
      <ScrollView style={s.grow} contentContainerStyle={s.content}>
        <View style={s.header}>
          <Text style={s.title}>Similar mornings</Text>
          <Text style={s.meta}>
            {"Today · Sleep " + time(reference.minutes * 60) + " · HRV 63 ms"}
          </Text>
        </View>
        <View style={s.stub}>
          <Text style={dailyCard.kicker}>ON THESE 6 MORNINGS</Text>
          <Text style={s.caption}>Summary card unchanged</Text>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

function Rated({ rating, size }: { rating?: string; size: number }) {
  return rating ? (
    <View accessible accessibilityLabel={rating}>
      <Face rating={rating as Satisfaction} size={size} />
    </View>
  ) : (
    <Text style={[s.caption, s.muted]}>Not rated</Text>
  );
}

function Workouts({ day, faces }: { day: Day; faces?: "inline" | "column" }) {
  if (!day.workouts.length) return <Text style={s.rest}>No workout</Text>;
  return (
    <View style={faces === "column" ? s.stack : s.chips}>
      {day.workouts.map((w, i) => (
        <View key={i} style={s.row}>
          <View
            style={[s.dot, { backgroundColor: palette[w.sport] ?? c.steel }]}
          />
          <Text style={[s.body, faces === "column" && s.grow]}>
            {shortActivity(w.sport)}{" "}
            <Text style={s.muted}>{time(w.seconds)}</Text>
          </Text>
          {faces === "inline" && w.satisfaction && (
            <Rated rating={w.satisfaction} size={16} />
          )}
          {faces === "column" && <Rated rating={w.satisfaction} size={20} />}
        </View>
      ))}
    </View>
  );
}

function Value({ text }: { text: string | null }) {
  return (
    <Text
      accessibilityLabel={text === null ? "No reading" : undefined}
      style={[s.value, text === null && s.muted]}
    >
      {text ?? "–"}
    </Text>
  );
}

/** One row. The value column follows the chosen metric. */
function Row({ day, metric }: { day: Day; metric: Metric }) {
  const ratings = metric === "Satisfaction";
  return (
    <View style={s.item}>
      <View style={s.entry}>
        <View style={[s.grow, s.stack]}>
          <Text style={s.strong}>{dateLabel.format(day.date)}</Text>
          <Workouts day={day} faces={ratings ? "column" : undefined} />
          {day.note && (
            <Text numberOfLines={1} style={s.quote}>
              “{day.note}”
            </Text>
          )}
        </View>
        {!ratings && (
          <Value text={metric === "Next HRV" ? hrv(day) : energy(day)} />
        )}
        <Chevron expanded={false} />
      </View>
    </View>
  );
}

// A · The app's segmented control, as in Overview's Daily and Trends.
function Segmented({ initial = "Next HRV" }: { initial?: Metric }) {
  const [metric, setMetric] = useState<Metric>(initial);
  return (
    <Screen>
      <View>
        <View style={s.subhead}>
          <Text style={s.heading}>6 mornings</Text>
          <View accessibilityRole="tablist" style={s.track}>
            {metrics.map((m) => (
              <Pressable
                key={m}
                accessibilityRole="tab"
                accessibilityState={{ selected: m === metric }}
                onPress={() => setMetric(m)}
                style={[s.segment, m === metric && s.chosen]}
              >
                <Text
                  numberOfLines={1}
                  style={[s.segmentText, m !== metric && s.muted]}
                >
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.caption}>Newest first · {explain[metric]}</Text>
        </View>
        {days.map((d) => (
          <Row key={d.date} day={d} metric={metric} />
        ))}
      </View>
    </Screen>
  );
}

// B · A column header: the button sits over the values it changes and the
// menu floats over the list instead of pushing it down.
function ColumnMenu({ initialOpen = false }: { initialOpen?: boolean }) {
  const [metric, setMetric] = useState<Metric>("Next HRV");
  const [open, setOpen] = useState(initialOpen);
  return (
    <Screen>
      <View>
        <Text style={[s.heading, s.below]}>6 mornings</Text>
        <View style={s.columns}>
          <Text style={[s.label, s.grow]}>NEWEST FIRST</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"Shown value, " + metric}
            accessibilityState={{ expanded: open }}
            hitSlop={6}
            onPress={() => setOpen(!open)}
            style={[s.pill, open && s.pillOpen]}
          >
            <Text style={s.pillText}>{metric}</Text>
            <Chevron expanded={open} color={c.easier} />
          </Pressable>
          {open && (
            <View style={s.menu}>
              {metrics.map((m, i) => (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityState={{ selected: m === metric }}
                  onPress={() => {
                    setMetric(m);
                    setOpen(false);
                  }}
                  style={[s.option, i > 0 && s.optionEdge]}
                >
                  <View style={s.grow}>
                    <Text style={s.strong}>{m}</Text>
                    <Text style={s.caption}>{explain[m]}</Text>
                  </View>
                  <Text style={s.check}>{m === metric ? "✓" : ""}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        {days.map((d) => (
          <Row key={d.date} day={d} metric={metric} />
        ))}
      </View>
    </Screen>
  );
}

// C · No switch: both next-morning values side by side and the workout
// rating beside each workout.
function Both() {
  return (
    <Screen>
      <View>
        <View style={s.subhead}>
          <Text style={s.heading}>6 mornings</Text>
          <Text style={s.caption}>
            Newest first · Values from the following morning
          </Text>
        </View>
        {days.map((d) => (
          <View key={d.date} style={s.item}>
            <View style={s.entry}>
              <View style={[s.grow, s.stack]}>
                <Text style={s.strong}>{dateLabel.format(d.date)}</Text>
                <Workouts day={d} faces="inline" />
                {d.note && (
                  <Text numberOfLines={1} style={s.quote}>
                    “{d.note}”
                  </Text>
                )}
              </View>
              <View style={s.pair}>
                {(
                  [
                    ["HRV", hrv(d)],
                    ["Energy", energy(d)],
                  ] as const
                ).map(([name, text]) => (
                  <View key={name} style={s.row}>
                    <Text style={s.caption}>{name}</Text>
                    <Text
                      accessibilityLabel={
                        text === null ? "No reading" : undefined
                      }
                      style={[s.small, text === null && s.muted]}
                    >
                      {text ?? "–"}
                    </Text>
                  </View>
                ))}
              </View>
              <Chevron expanded={false} />
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

export const Now: Story = {
  name: "0 · Now",
  render: () => (
    <MorningExplorer
      days={days}
      reference={reference}
      today
      report={report}
      failed={false}
      loading={false}
      available={days.length}
      retry={() => {}}
      close={() => {}}
    />
  ),
};
export const A: Story = {
  name: "A · Segmented control",
  render: () => <Segmented />,
};
export const ARatings: Story = {
  name: "A · Satisfaction selected",
  render: () => <Segmented initial="Satisfaction" />,
};
export const B: Story = {
  name: "B · Column menu",
  render: () => <ColumnMenu />,
};
export const BOpen: Story = {
  name: "B · Menu open",
  render: () => <ColumnMenu initialOpen />,
};
export const C: Story = {
  name: "C · Both values, no switch",
  render: () => <Both />,
};

const s = StyleSheet.create({
  screen: { flex: 1, paddingTop: 10, backgroundColor: c.background },
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: 40 },
  topBar: {
    minHeight: 52,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  header: { gap: 5 },
  title: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
  },
  stub: {
    backgroundColor: c.panel,
    borderRadius: 18,
    padding: 17,
    gap: 6,
    opacity: 0.6,
  },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: c.text },
  below: { paddingBottom: 6 },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: c.text },
  body: { fontSize: 15, lineHeight: 21, color: c.text },
  meta: { fontSize: 14, lineHeight: 20, color: c.muted },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    color: c.muted,
    fontVariant: ["tabular-nums"],
  },
  muted: { color: c.muted },
  quote: { fontSize: 14, lineHeight: 20, color: c.easier },
  rest: { fontSize: 15, lineHeight: 21, color: c.steel },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1 },
  stack: { gap: 4 },
  dot: { height: 8, width: 8, borderRadius: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 2 },
  subhead: { gap: 8, paddingBottom: 10 },
  item: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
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
  // A
  track: {
    flexDirection: "row",
    backgroundColor: c.panel,
    borderRadius: 12,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  chosen: { backgroundColor: c.secondaryAction },
  segmentText: { color: c.text, fontSize: 14, fontWeight: "600" },
  // B
  columns: {
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 8,
  },
  label: {
    color: c.muted,
    fontSize: 11,
    letterSpacing: 1.2,
    fontWeight: "700",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minHeight: 32,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.tileEdge,
  },
  pillOpen: { backgroundColor: c.panel },
  pillText: { color: c.easier, fontSize: 14, fontWeight: "600" },
  menu: {
    position: "absolute",
    top: 40,
    right: 0,
    width: 280,
    backgroundColor: c.panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.tileEdge,
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  option: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  optionEdge: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  check: { width: 16, color: c.easier, fontSize: 15, fontWeight: "700" },
  // C
  pair: { alignItems: "flex-end", gap: 2, minWidth: 92 },
  small: {
    color: c.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    minWidth: 46,
    textAlign: "right",
  },
});
