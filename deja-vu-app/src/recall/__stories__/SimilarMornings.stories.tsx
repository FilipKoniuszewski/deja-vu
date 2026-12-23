import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chevron } from "../../Chevron";
import { colors as c } from "../../colors";
import { dailyCard } from "../../dailyCard";
import { StoryStep, StoryText } from "../../StoryStep";

const meta = {
  title: "Proposals/Similar mornings",
  tags: ["!autodocs"],
  parameters: { page: true },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// Same fictional May and June 2026 mornings in each layout, one workout per day.
const days = [
  {
    date: "Mon 8 Jun",
    sleep: 398,
    hrv: 61,
    morning: "Heavy legs. Not sure how the hills will feel.",
    sport: "Cycling",
    duration: 75,
    harder: true,
    feedback: "The first climb was tough. Glad I finished the loop.",
    energy: 3,
  },
  {
    date: "Sat 6 Jun",
    sleep: 412,
    hrv: 64,
    morning: "Still sleepy after an early start.",
    sport: "Running",
    duration: 40,
    harder: false,
    feedback: "An easy loop along the river.",
    energy: 4,
  },
  {
    date: "Wed 3 Jun",
    sleep: 405,
    hrv: 59,
    morning: "Legs still tired from yesterday.",
    sport: "Cycling",
    duration: 55,
    harder: true,
    feedback: "Had to take longer breaks between efforts.",
    energy: 2,
  },
  {
    date: "Mon 1 Jun",
    sleep: 420,
    hrv: 63,
    morning: "Woke up twice. A little stiff.",
    sport: "Swimming",
    duration: 45,
    harder: null,
    feedback: null,
    energy: null,
  },
  {
    date: "Fri 29 May",
    sleep: 396,
    hrv: 65,
    morning: "Low energy before the ride.",
    sport: "Cycling",
    duration: 90,
    harder: true,
    feedback: "A tougher ride than I had in mind.",
    energy: 3,
  },
  {
    date: "Tue 26 May",
    sleep: 415,
    hrv: 60,
    morning: "Short night but happy to get outside.",
    sport: "Running",
    duration: 35,
    harder: false,
    feedback: "Comfortable all the way home.",
    energy: 4,
  },
];
type Day = (typeof days)[number];
const today = { sleep: 411, hrv: 63 };
const sleep = (minutes: number) =>
  Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
const delta = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
const effort = (day: Day) =>
  day.harder === null
    ? "Unrated"
    : day.harder
      ? "Harder than expected"
      : "As expected";

function Sheet({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  if (!open)
    return (
      <View style={s.screen}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(true)}
          style={s.control}
        >
          <Text style={s.strong}>Explore similar mornings</Text>
        </Pressable>
      </View>
    );
  return (
    <View style={s.screen}>
      <View style={s.row}>
        <Text style={dailyCard.kicker}>DÉJÀ VU</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(false)}
          style={s.done}
        >
          <Text style={s.strong}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.stack}>
          <Text accessibilityRole="header" style={s.title}>
            Similar mornings
          </Text>
          <Text style={s.meta}>Today · Fri 12 Jun 2026</Text>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

function Choices({
  items,
  value,
  select,
}: {
  items: string[];
  value: string;
  select: (v: string) => void;
}) {
  return (
    <View style={s.segment}>
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: item === value }}
          onPress={() => select(item)}
          style={[s.control, item === value && s.active]}
        >
          <Text style={[s.small, item === value && s.white]}>{item}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Timeline({ day }: { day: Day }) {
  return (
    <View>
      <StoryStep
        label="Morning"
        color={c.easier}
        detail={sleep(day.sleep) + " · " + day.hrv + " ms"}
      >
        <StoryText>{"“" + day.morning + "”"}</StoryText>
      </StoryStep>
      <StoryStep
        label={day.sport}
        color={c.accentText}
        detail={day.duration + " min"}
      >
        <StoryText>
          {"*" +
            effort(day) +
            "*" +
            (day.feedback ? "\n“" + day.feedback + "”" : "")}
        </StoryText>
      </StoryStep>
      <StoryStep label="Next morning" color={c.fitness} last>
        <StoryText>
          {day.energy === null
            ? "No check-in recorded."
            : "Energy *" + day.energy + "/5*"}
        </StoryText>
      </StoryStep>
    </View>
  );
}

function Journal() {
  const [day, pick] = useState(days[0]);
  return (
    <Sheet>
      <View style={s.stack}>
        <Text style={s.heading}>{days.length} mornings like today</Text>
        <Text style={s.meta}>
          Sleep {sleep(today.sleep)} · HRV {today.hrv} ms
        </Text>
      </View>
      <ScrollView
        horizontal
        contentContainerStyle={[s.row, { flexGrow: 1 }]}
        showsHorizontalScrollIndicator={false}
      >
        {days.map((d) => (
          <Pressable
            key={d.date}
            accessibilityRole="button"
            accessibilityLabel={d.date}
            accessibilityState={{ selected: d === day }}
            onPress={() => pick(d)}
            style={[s.date, d === day && s.picked]}
          >
            <Text style={[s.small, d === day && s.blue]}>
              {d.date.split(" ")[2]}
            </Text>
            <Text style={s.number}>{d.date.split(" ")[1]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.feature}>
        <View style={s.stack}>
          <Text style={dailyCard.title}>{day.date}</Text>
          <Text style={s.meta}>
            vs today · Sleep {delta(day.sleep - today.sleep)} min · HRV{" "}
            {delta(day.hrv - today.hrv)} ms
          </Text>
        </View>
        <Timeline day={day} />
      </View>
    </Sheet>
  );
}

function List({ rows, compare = false }: { rows: Day[]; compare?: boolean }) {
  const [open, set] = useState<Day>();
  const [mode, change] = useState("Readings");
  const diff = mode === "vs today";
  return (
    <View style={s.list}>
      {compare && (
        <>
          <Choices
            items={["Readings", "vs today"]}
            value={mode}
            select={change}
          />
          <View style={s.columns}>
            <Text style={[s.small, s.name]}>Morning</Text>
            <Text style={[s.small, s.sleep]}>Sleep</Text>
            <Text style={[s.small, s.hrv]}>HRV</Text>
            <View style={{ width: 20 }} />
          </View>
        </>
      )}
      {rows.map((d) => (
        <View key={d.date} style={s.line}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: d === open }}
            onPress={() => set(d === open ? undefined : d)}
            style={({ pressed }) => [s.columns, pressed && { opacity: 0.6 }]}
          >
            <View style={[s.stack, s.name]}>
              <Text style={s.strong}>{d.date}</Text>
              <Text style={s.meta}>
                {d.sport} · {d.duration} min
              </Text>
            </View>
            {compare ? (
              <>
                <Text style={[s.measure, s.sleep]}>
                  {diff
                    ? delta(d.sleep - today.sleep) + " min"
                    : sleep(d.sleep)}
                </Text>
                <Text style={[s.measure, s.hrv]}>
                  {diff ? delta(d.hrv - today.hrv) : d.hrv} ms
                </Text>
              </>
            ) : (
              <Text style={s.small}>{d.harder ? "Harder" : effort(d)}</Text>
            )}
            <Chevron expanded={d === open} />
          </Pressable>
          {d === open && (
            <View style={s.detail}>
              <Timeline day={d} />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function Compare() {
  return (
    <Sheet>
      <View style={[s.row, s.panel]}>
        <View style={s.stack}>
          <Text style={s.small}>Matches</Text>
          <Text style={s.number}>{days.length}</Text>
        </View>
        <View style={s.stack}>
          <Text style={s.small}>Sleep today</Text>
          <Text style={s.number}>{sleep(today.sleep)}</Text>
        </View>
        <View style={s.stack}>
          <Text style={s.small}>HRV today</Text>
          <Text style={s.number}>{today.hrv} ms</Text>
        </View>
      </View>
      <List rows={days} compare />
    </Sheet>
  );
}

function Outcomes() {
  const [filter, select] = useState("All");
  const rated = days.filter((d) => d.harder !== null);
  const hard = rated.filter((d) => d.harder);
  const rows =
    filter === "All"
      ? days
      : filter === "Harder"
        ? hard
        : rated.filter((d) => !d.harder);
  return (
    <Sheet>
      <Text style={s.meta}>
        {days.length} matches · Sleep {sleep(today.sleep)} · HRV {today.hrv} ms
      </Text>
      <View style={[s.panel, s.answer]}>
        <Text style={dailyCard.kicker}>TRAINING</Text>
        <Text style={dailyCard.title}>How did the workouts feel?</Text>
        <View style={s.stat}>
          <Text style={s.big}>
            {hard.length}
            <Text style={s.denominator}> / {rated.length}</Text>
          </Text>
          <Text style={[s.strong, s.name]}>
            rated workouts felt harder than expected
          </Text>
        </View>
        <View style={s.row}>
          {rated.map((d) => (
            <View
              key={d.date}
              style={[
                s.bar,
                { backgroundColor: d.harder ? c.accentText : c.easier },
              ]}
            />
          ))}
        </View>
        <View style={s.legend}>
          {[
            [c.accentText, "Harder"],
            [c.easier, "As expected"],
          ].map(([color, text]) => (
            <View key={text} style={s.row}>
              <View style={[s.dot, { backgroundColor: color }]} />
              <Text style={s.meta}>{text}</Text>
            </View>
          ))}
        </View>
        <Text style={s.meta}>
          All 3 rides felt harder. Both runs felt as expected. The swim was
          unrated.
        </Text>
      </View>
      <View style={s.list}>
        <Text style={s.heading}>Mornings behind the numbers</Text>
        <Choices
          items={["All", "Harder", "As expected"]}
          value={filter}
          select={select}
        />
        <List key={filter} rows={rows} />
      </View>
    </Sheet>
  );
}

export const A: Story = { name: "A · Journal", render: () => <Journal /> };
export const B: Story = { name: "B · Compare", render: () => <Compare /> };
export const C: Story = { name: "C · Outcomes", render: () => <Outcomes /> };

const s = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: c.background,
  },
  content: { gap: 20, paddingTop: 4, paddingBottom: 40 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  done: {
    minHeight: 44,
    justifyContent: "center",
    minWidth: 44,
    alignItems: "flex-end",
  },
  stack: { gap: 4 },
  title: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
  },
  heading: { fontSize: 18, fontWeight: "700", color: c.text },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: c.text },
  meta: { fontSize: 14, lineHeight: 20, color: c.muted },
  small: { fontSize: 13, fontWeight: "600", color: c.muted },
  white: { color: c.text },
  blue: { color: c.easier },
  segment: {
    flexDirection: "row",
    backgroundColor: c.panel,
    padding: 3,
    borderRadius: 14,
  },
  control: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  active: { backgroundColor: c.secondaryAction },
  date: {
    flex: 1,
    minWidth: 44,
    gap: 5,
    alignItems: "center",
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: c.tileEdge,
    borderRadius: 14,
  },
  picked: { borderColor: c.easier, backgroundColor: c.secondaryAction },
  number: {
    fontSize: 20,
    fontWeight: "700",
    color: c.text,
    fontVariant: ["tabular-nums"],
  },
  feature: {
    ...dailyCard.report,
    borderTopColor: c.easier,
    backgroundColor: c.panel,
    gap: 22,
  },
  panel: { padding: 17, backgroundColor: c.panel, borderRadius: 18 },
  list: { gap: 12 },
  columns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 5,
  },
  name: { flex: 1 },
  sleep: { width: 70, textAlign: "right" },
  hrv: { width: 58, textAlign: "right" },
  measure: { fontSize: 15, color: c.text, fontVariant: ["tabular-nums"] },
  line: { borderTopWidth: 1, borderColor: c.tileEdge, paddingTop: 7 },
  detail: {
    padding: 15,
    backgroundColor: c.panel,
    borderRadius: 16,
    marginTop: 8,
  },
  answer: { gap: 13 },
  stat: { flexDirection: "row", gap: 16, alignItems: "center" },
  big: { color: c.text, fontSize: 46, fontWeight: "700" },
  denominator: { fontSize: 24, color: c.muted },
  bar: { height: 9, borderRadius: 3, flex: 1 },
  legend: { flexDirection: "row", gap: 18, flexWrap: "wrap" },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
