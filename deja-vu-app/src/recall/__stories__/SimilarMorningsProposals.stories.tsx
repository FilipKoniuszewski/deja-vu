import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chevron } from "../../Chevron";
import { colors as c } from "../../colors";
import { dailyCard } from "../../dailyCard";
import { StoryStep } from "../../StoryStep";
import { shiftDay } from "../../health/dayNavigation";
import { workoutDuration } from "../../health/formatWorkout";
import { MorningExplorer } from "../MorningExplorer";
import { sportGroups, type ExplorerDay as Day } from "../explorerDays";
import { outcomes } from "../outcomes";

const meta = {
  title: "Proposals/Similar mornings v2",
  tags: ["!autodocs"],
  parameters: { page: true },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// Fictional year of matches with the same shape as real use: long HealthKit
// names, two workouts on one day, days without a workout and missing next-day
// readings. Storybook's clock is 12 June 2026.
const strength = "Traditional strength training";
type Session = [sport: string, minutes: number, rating?: string];
function day(
  [y, m, d]: [number, number, number],
  sleep: number,
  hrv: number,
  nextHrv: number | null,
  sessions: Session[],
  extra: Partial<Day> = {},
): Day {
  return {
    date: +new Date(y, m - 1, d),
    sleep,
    hrv,
    resting: nextHrv === null ? null : 49 + (hrv % 3),
    nextHrv,
    nextResting: nextHrv === null ? null : 49 + (nextHrv % 3),
    workouts: sessions.map(([sport, minutes, rating]) => ({
      sport,
      seconds: minutes * 60,
      rating,
    })),
    ...extra,
  };
}
const days: Day[] = [
  day(
    [2026, 6, 8],
    409,
    77,
    82,
    [
      ["Running", 52],
      [strength, 78, "As expected"],
    ],
    { energy: 3, nextEnergy: 4, note: "Stiff back, otherwise fine." },
  ),
  day([2026, 5, 28], 431, 68, 71, [["Running", 41]]),
  day([2026, 5, 14], 405, 75, 74, [["Swimming", 38]]),
  day([2026, 5, 2], 414, 75, null, [[strength, 121, "Harder than expected"]], {
    note: "Long session planned, legs feel fine.",
  }),
  day([2026, 4, 19], 398, 80, 84, [
    ["Cycling", 118],
    ["Swimming", 34],
  ]),
  day([2026, 4, 7], 425, 76, 79, []),
  day(
    [2026, 3, 25],
    371,
    82,
    76,
    [
      ["Hiking", 296],
      ["Hiking", 139],
    ],
    { energy: 2, nextEnergy: 3, note: "Early start for the mountains." },
  ),
  day([2026, 3, 11], 433, 74, 77, [[strength, 71]]),
  day([2026, 2, 27], 412, 78, 80, [
    ["Swimming", 33],
    [strength, 102, "As expected"],
  ]),
  day([2026, 2, 14], 397, 70, 73, [
    ["Swimming", 36],
    ["Running", 19],
  ]),
  day([2026, 1, 31], 436, 74, null, [[strength, 84]]),
  day([2026, 1, 18], 432, 71, 75, []),
  day([2026, 1, 6], 440, 72, 70, [["Swimming", 29]]),
  day([2025, 12, 20], 437, 73, 78, [["Swimming", 37]]),
  day([2025, 11, 29], 418, 77, 74, []),
  day([2025, 11, 8], 423, 79, 81, [
    ["Swimming", 31],
    ["Running", 22],
  ]),
  day([2025, 10, 17], 401, 81, 77, [["Swimming", 40]]),
  day([2025, 9, 26], 444, 76, 80, [["Swimming", 35]]),
  day([2025, 8, 30], 389, 79, 83, [["Running", 47]]),
  day([2025, 7, 19], 410, 74, null, []),
];
const reference = { date: +new Date(2026, 5, 12), minutes: 402, hrv: 79 };
const report = outcomes(
  days,
  days.flatMap((d) => [
    { date: d.date, hrv: d.hrv, resting: d.resting },
    { date: shiftDay(d.date, 1), hrv: d.nextHrv, resting: d.nextResting },
  ]),
  reference.date,
  1,
);
const active = days.filter((d) => d.workouts.length).length;
const sessions = days.reduce((n, d) => n + d.workouts.length, 0);

// Shared fixes in every proposal: durations never break, HealthKit names are
// short, the scroll bar sits at the screen edge and the bar keeps the title.
const shortNames: Record<string, string> = {
  [strength]: "Strength",
  "Functional strength training": "Functional strength",
  "High intensity interval training": "HIIT",
};
const sportName = (sport: string) => shortNames[sport] ?? sport;
const nb = (text: string) => text.replace(/ /g, "\u00a0");
const time = (seconds: number) => nb(workoutDuration(seconds));
const signed = (n: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n);
const average = (n: number | null) =>
  n === null ? "–" : signed(Number(n.toFixed(1)));
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const withYear = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const month = new Intl.DateTimeFormat("en-GB", { month: "long" });
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const thisYear = (date: number) =>
  new Date(date).getFullYear() === new Date(reference.date).getFullYear();
const dateLabel = (date: number) =>
  (thisYear(date) ? dayMonth : withYear).format(date);
const referenceLine =
  "Today · Sleep " +
  time(reference.minutes * 60) +
  " · HRV\u00a0" +
  reference.hrv +
  "\u00a0ms";

const groups = sportGroups(days);
const palette = [c.easier, c.fitness, c.improved, c.steel];
const named = groups.filter((g) => g.name !== "Other sports");
const colorOf = (sport: string) => {
  const i = named.findIndex((g) => g.name === sport);
  return palette[i < 0 ? 3 : i];
};

function Sheet({ children }: { children: ReactNode }) {
  const [shown, show] = useState(true);
  const [compact, setCompact] = useState(false);
  if (!shown)
    return (
      <View style={s.screen}>
        <Pressable
          accessibilityRole="button"
          onPress={() => show(true)}
          style={s.reopen}
        >
          <Text style={s.strong}>Explore similar mornings</Text>
        </Pressable>
      </View>
    );
  return (
    <View style={s.screen}>
      <View style={[s.bar, compact && s.barEdge]}>
        {compact ? (
          <View style={s.grow}>
            <Text style={s.strong} numberOfLines={1}>
              Similar mornings
            </Text>
            <Text style={s.caption} numberOfLines={1}>
              {referenceLine}
            </Text>
          </View>
        ) : (
          <Text style={[dailyCard.kicker, s.grow]}>DÉJÀ VU</Text>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => show(false)}
          style={s.done}
        >
          <Text style={s.strong}>Done</Text>
        </Pressable>
      </View>
      <ScrollView
        style={s.grow}
        scrollEventThrottle={16}
        onScroll={(e) => setCompact(e.nativeEvent.contentOffset.y > 64)}
        contentContainerStyle={s.content}
      >
        <View style={s.header}>
          <Text accessibilityRole="header" style={s.title}>
            Similar mornings
          </Text>
          <Text style={s.meta}>{referenceLine}</Text>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

function useOpen(initial: number | null) {
  const [open, setOpen] = useState(initial);
  return {
    isOpen: (date: number) => open === date,
    toggle: (date: number) => setOpen(open === date ? null : date),
  };
}

function SportBar() {
  return (
    <View style={s.barRow}>
      {groups.map((g, i) => (
        <View
          key={g.name}
          style={[s.segment, { flex: g.count, backgroundColor: palette[i] }]}
        />
      ))}
    </View>
  );
}

function Legend({ grid = false }: { grid?: boolean }) {
  return (
    <View style={grid ? s.legendGrid : s.legend}>
      {groups.map((g, i) => (
        <View key={g.name} style={[s.line, grid && s.legendCell]}>
          <View style={[s.dot, { backgroundColor: palette[i] }]} />
          <Text style={[s.key, grid && s.grow]} numberOfLines={1}>
            {g.name === "Other sports" ? "Other" : sportName(g.name)}
          </Text>
          <Text style={[s.key, s.count]}>{g.count}</Text>
        </View>
      ))}
    </View>
  );
}

function NextMorningStats() {
  const rows = [
    ["HRV", "ms", report.hrv],
    ["Resting HR", "bpm", report.resting],
  ] as const;
  return (
    <>
      {rows.map(([name, unit, m]) => (
        <View key={name} style={s.line}>
          <Text style={[s.body, s.grow]}>{name}</Text>
          <Text style={s.caption}>{m.count} pairs</Text>
          <Text style={s.value}>
            {average(m.mean)} {unit}
          </Text>
        </View>
      ))}
      <Text style={s.caption}>
        Average change from each matched morning to the next. Only dates with
        both readings count.
      </Text>
    </>
  );
}

function Workouts({ day: d }: { day: Day }) {
  if (!d.workouts.length) return <Text style={s.rest}>No workout</Text>;
  return (
    <View style={s.chips}>
      {d.workouts.map((w, i) => (
        <View key={i} style={s.line}>
          <View style={[s.dot, { backgroundColor: colorOf(w.sport) }]} />
          <Text style={s.body}>
            {sportName(w.sport)}{" "}
            <Text style={s.muted}>{time(Math.round(w.seconds / 60) * 60)}</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

function DayDetail({ day: d, inset }: { day: Day; inset?: boolean }) {
  const after =
    d.nextHrv != null || d.nextResting != null || d.nextEnergy != null;
  return (
    <View style={[s.detail, inset && s.detailInset]}>
      <StoryStep
        label="Morning"
        color={c.easier}
        detail={time(d.sleep * 60) + " · " + d.hrv + "\u00a0ms"}
        last={!d.workouts.length && !after}
      >
        <Text style={s.meta}>
          vs today · Sleep {signed(d.sleep - reference.minutes)} min · HRV{" "}
          {signed(d.hrv - reference.hrv)} ms
        </Text>
        {d.energy != null && <Text style={s.body}>Energy {d.energy}/5</Text>}
        {d.note && <Text style={s.body}>“{d.note}”</Text>}
      </StoryStep>
      {d.workouts.map((w, i) => (
        <StoryStep
          key={i}
          label={sportName(w.sport)}
          detail={time(w.seconds)}
          color={c.accentText}
          last={!after && i === d.workouts.length - 1}
        >
          <Text style={w.rating ? s.body : s.meta}>
            {w.rating ?? "Not rated"}
          </Text>
        </StoryStep>
      ))}
      {after && (
        <StoryStep
          label="Next morning"
          color={c.fitness}
          detail={dateLabel(shiftDay(d.date, 1))}
          last
        >
          {d.nextHrv != null && (
            <Text style={s.body}>
              HRV {d.hrv} → {d.nextHrv} ms
            </Text>
          )}
          {d.resting != null && d.nextResting != null && (
            <Text style={s.body}>
              Resting HR {d.resting} → {d.nextResting} bpm
            </Text>
          )}
          {d.nextEnergy != null && (
            <Text style={s.body}>Energy {d.nextEnergy}/5</Text>
          )}
        </StoryStep>
      )}
      {d.workouts.length > 0 && (
        <View style={[s.line, s.more]}>
          <Text style={s.link}>Workout details</Text>
          <Chevron expanded={false} />
        </View>
      )}
    </View>
  );
}

// A · Keeps the chosen list. The row's right side shows what changed next,
// because the matched morning's own sleep and HRV are close to today by design.
function ProposalA({ initial = null }: { initial?: number | null }) {
  const { isOpen, toggle } = useOpen(initial);
  return (
    <Sheet>
      <View style={s.card}>
        <Text style={dailyCard.kicker}>ON THESE {days.length} MORNINGS</Text>
        <View style={s.hero}>
          <Text style={s.big}>{active}</Text>
          <View style={s.grow}>
            <Text style={s.heading}>of {days.length} days had a workout</Text>
            <Text style={s.meta}>
              {sessions} workouts · {days.length - active} days without
            </Text>
          </View>
        </View>
        <SportBar />
        <Legend grid />
        <View style={s.rule}>
          <Text style={[dailyCard.kicker, { color: c.fitness }]}>
            THE NEXT MORNING
          </Text>
          <NextMorningStats />
        </View>
      </View>
      <View>
        <View style={s.subhead}>
          <Text style={s.heading}>{days.length} mornings</Text>
          <Text style={s.caption}>
            Newest first. Next HRV compares the following morning with that day.
          </Text>
        </View>
        {days.map((d) => {
          const open = isOpen(d.date);
          const change = d.nextHrv == null ? null : d.nextHrv - d.hrv;
          return (
            <View key={d.date} style={s.item}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                onPress={() => toggle(d.date)}
                style={({ pressed }) => [s.entry, pressed && s.pressed]}
              >
                <View style={[s.grow, s.stack]}>
                  <Text style={s.strong}>{dateLabel(d.date)}</Text>
                  <Workouts day={d} />
                  {!open && d.note && (
                    <Text numberOfLines={1} style={s.quote}>
                      “{d.note}”
                    </Text>
                  )}
                </View>
                <View style={s.next}>
                  <Text style={s.caption}>Next HRV</Text>
                  <Text
                    accessibilityLabel={
                      change === null ? "No reading" : undefined
                    }
                    style={[s.value, change === null && s.muted]}
                  >
                    {change === null ? "–" : signed(change) + "\u00a0ms"}
                  </Text>
                </View>
                <Chevron expanded={open} />
              </Pressable>
              {open && <DayDetail day={d} />}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

// B · A compact ledger grouped by month. One line per workout with durations
// in a column, so a year of matches scans like a training log.
function ProposalB({ initial = null }: { initial?: number | null }) {
  const { isOpen, toggle } = useOpen(initial);
  const months = new Map<string, Day[]>();
  for (const d of days) {
    const date = new Date(d.date);
    const key = (thisYear(d.date) ? month : monthYear).format(date);
    months.set(key, [...(months.get(key) ?? []), d]);
  }
  return (
    <Sheet>
      <View style={s.card}>
        <View style={s.figures}>
          {(
            [
              [days.length, "mornings"],
              [active, "with a workout"],
              [sessions, "workouts"],
            ] as const
          ).map(([n, label]) => (
            <View key={label} style={s.figure}>
              <Text style={s.figureValue}>{n}</Text>
              <Text style={s.caption}>{label}</Text>
            </View>
          ))}
        </View>
        <SportBar />
        <Legend />
        <View style={s.rule}>
          <Text style={s.body}>
            Next morning HRV{" "}
            <Text style={s.bold}>{average(report.hrv.mean) + "\u00a0ms"}</Text>{" "}
            on average
          </Text>
          <Text style={s.caption}>
            {report.hrv.count} pairs · Resting HR {average(report.resting.mean)}{" "}
            bpm, {report.resting.count} pairs
          </Text>
        </View>
      </View>
      <Text style={s.caption}>
        Matched on sleep and HRV. Open a day for its readings and the next
        morning.
      </Text>
      {[...months].map(([name, list]) => (
        <View key={name} style={s.stack}>
          <View style={s.monthHead}>
            <Text style={s.month}>{name.toUpperCase()}</Text>
            <Text style={s.caption}>
              {list.length === 1 ? "1 morning" : list.length + " mornings"}
            </Text>
          </View>
          <View style={s.inset}>
            {list.map((d, i) => {
              const open = isOpen(d.date);
              const date = new Date(d.date);
              return (
                <View key={d.date} style={i > 0 && s.hairline}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={dateLabel(d.date)}
                    accessibilityState={{ expanded: open }}
                    onPress={() => toggle(d.date)}
                    style={({ pressed }) => [s.ledger, pressed && s.pressed]}
                  >
                    <View style={s.dateBlock}>
                      <Text style={s.dayNumber}>{date.getDate()}</Text>
                      <Text style={s.weekday}>
                        {weekday.format(date).toUpperCase()}
                      </Text>
                    </View>
                    <View style={[s.grow, s.ledgerLines]}>
                      {d.workouts.length ? (
                        d.workouts.map((w, j) => (
                          <View key={j} style={s.line}>
                            <View
                              style={[
                                s.dot,
                                { backgroundColor: colorOf(w.sport) },
                              ]}
                            />
                            <Text style={[s.body, s.grow]} numberOfLines={1}>
                              {sportName(w.sport)}
                            </Text>
                            <Text style={s.duration}>
                              {time(Math.round(w.seconds / 60) * 60)}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text style={s.rest}>No workout</Text>
                      )}
                      {!open && d.note && (
                        <Text numberOfLines={1} style={s.quote}>
                          “{d.note}”
                        </Text>
                      )}
                    </View>
                    <Chevron expanded={open} />
                  </Pressable>
                  {open && <DayDetail day={d} inset />}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </Sheet>
  );
}

// C · Answers "what did I do on mornings like this?" directly. Each group lists
// its dates. A day with two sports appears in both groups and says so.
type Entry = { day: Day; seconds: number; label?: string; also: string[] };
function ProposalC({ initial = null }: { initial?: number | null }) {
  const { isOpen, toggle } = useOpen(initial);
  const [expanded, setExpanded] = useState<string[]>([]);
  const entries = (match: (sport: string) => boolean, bySport: boolean) =>
    days.flatMap((d): Entry[] => {
      const own = d.workouts.filter((w) => match(w.sport));
      if (!own.length) return [];
      const others = d.workouts.filter((w) => !match(w.sport));
      return [
        {
          day: d,
          seconds: own.reduce((n, w) => n + w.seconds, 0),
          // The duration is a total, so say when it covers several sessions.
          label:
            [
              !bySport &&
                [...new Set(own.map((w) => sportName(w.sport)))].join(", "),
              own.length > 1 && own.length + " sessions",
            ]
              .filter(Boolean)
              .join(" · ") || undefined,
          also: [...new Set(others.map((w) => sportName(w.sport)))],
        },
      ];
    });
  const sections = [
    ...named.map((g, i) => ({
      name: sportName(g.name),
      color: palette[i],
      sessions: g.count,
      list: entries((sport) => sport === g.name, true),
    })),
    {
      name: "Other",
      color: palette[3],
      sessions: groups.find((g) => g.name === "Other sports")?.count ?? 0,
      list: entries((sport) => !named.some((g) => g.name === sport), false),
    },
  ].filter((section) => section.list.length);
  const rest = days.filter((d) => !d.workouts.length);
  return (
    <Sheet>
      <View style={s.stack}>
        <Text style={s.heading}>
          {active} of {days.length} mornings had a workout
        </Text>
        <Text style={s.meta}>
          {sessions} workouts · {rest.length} days without. A day with two
          sports appears in both groups.
        </Text>
      </View>
      {[
        ...sections,
        {
          name: "No workout",
          color: c.tileEdge,
          sessions: 0,
          list: rest.map((d) => ({ day: d, seconds: 0, also: [] })),
        },
      ].map((section) => {
        const all = expanded.includes(section.name);
        const shown = all ? section.list : section.list.slice(0, 4);
        const count = section.list.length;
        return (
          <View
            key={section.name}
            style={[s.groupCard, { borderLeftColor: section.color }]}
          >
            <View style={s.line}>
              <Text style={[s.heading, s.grow]}>{section.name}</Text>
              <Text style={s.caption}>
                {section.sessions > count
                  ? `${section.sessions} sessions on ${count} days`
                  : count === 1
                    ? "1 day"
                    : count + " days"}
              </Text>
            </View>
            {shown.map((e: Entry) => {
              const open = isOpen(e.day.date);
              return (
                <View key={e.day.date} style={s.hairline}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    onPress={() => toggle(e.day.date)}
                    style={({ pressed }) => [s.groupRow, pressed && s.pressed]}
                  >
                    <View style={s.grow}>
                      <Text style={s.body}>{dateLabel(e.day.date)}</Text>
                      {(!!e.label || e.also.length > 0) && (
                        <Text style={s.caption}>
                          {[
                            e.label,
                            e.also.length && "also " + e.also.join(", "),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      )}
                    </View>
                    {e.seconds > 0 && (
                      <Text style={s.duration}>
                        {time(Math.round(e.seconds / 60) * 60)}
                      </Text>
                    )}
                    <Chevron expanded={open} />
                  </Pressable>
                  {open && <DayDetail day={e.day} inset />}
                </View>
              );
            })}
            {section.list.length > 4 && (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setExpanded(
                    all
                      ? expanded.filter((n) => n !== section.name)
                      : [...expanded, section.name],
                  )
                }
                style={[s.hairline, s.groupRow]}
              >
                <Text style={s.link}>
                  {all ? "Show fewer" : `Show ${section.list.length - 4} more`}
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}
      <View style={s.card}>
        <Text style={[dailyCard.kicker, { color: c.fitness }]}>
          THE NEXT MORNING · ALL {days.length}
        </Text>
        <NextMorningStats />
      </View>
    </Sheet>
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
  name: "A · Next HRV in each row",
  render: () => <ProposalA />,
};
export const AOpen: Story = {
  name: "A · Day opened",
  render: () => <ProposalA initial={days[0].date} />,
};
export const B: Story = {
  name: "B · Months",
  render: () => <ProposalB />,
};
export const BOpen: Story = {
  name: "B · Day opened",
  render: () => <ProposalB initial={days[0].date} />,
};
export const C: Story = {
  name: "C · By activity",
  render: () => <ProposalC />,
};

const s = StyleSheet.create({
  screen: { flex: 1, paddingTop: 10, backgroundColor: c.background },
  reopen: { padding: 24 },
  bar: {
    minHeight: 52,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "transparent",
  },
  barEdge: { borderBottomColor: c.tileEdge },
  done: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: 48 },
  header: { gap: 5 },
  title: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: c.text,
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    color: c.text,
    flexShrink: 1,
  },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: c.text },
  bold: { fontWeight: "700" },
  body: { fontSize: 15, lineHeight: 21, color: c.text },
  meta: {
    fontSize: 14,
    lineHeight: 20,
    color: c.muted,
    fontVariant: ["tabular-nums"],
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    color: c.muted,
    fontVariant: ["tabular-nums"],
  },
  muted: { color: c.muted },
  quote: { fontSize: 14, lineHeight: 20, color: c.easier },
  rest: { fontSize: 15, lineHeight: 21, color: c.steel },
  link: { fontSize: 14, lineHeight: 20, color: c.easier, fontWeight: "600" },
  grow: { flex: 1 },
  stack: { gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  pressed: { opacity: 0.65 },
  card: { backgroundColor: c.panel, borderRadius: 18, padding: 17, gap: 12 },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  big: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: "800",
    color: c.text,
    fontVariant: ["tabular-nums"],
  },
  barRow: { flexDirection: "row", gap: 4 },
  segment: { height: 7, borderRadius: 4 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6 },
  legendGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  legendCell: { width: "50%", paddingRight: 16 },
  key: { fontSize: 14, lineHeight: 19, color: c.text },
  count: { color: c.muted, fontVariant: ["tabular-nums"] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rule: {
    borderTopColor: c.tileEdge,
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  value: {
    color: c.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "600",
    textAlign: "right",
    minWidth: 64,
    fontVariant: ["tabular-nums"],
  },
  subhead: { gap: 3, paddingBottom: 10 },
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
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 2 },
  next: { alignItems: "flex-end", gap: 1 },
  detail: {
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  detailInset: {
    backgroundColor: c.background,
    marginHorizontal: 10,
    marginBottom: 10,
  },
  more: { justifyContent: "space-between", minHeight: 40, paddingTop: 4 },
  figures: { flexDirection: "row", gap: 8 },
  figure: { flex: 1, gap: 2 },
  figureValue: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    color: c.text,
    fontVariant: ["tabular-nums"],
  },
  monthHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  month: {
    color: c.muted,
    fontSize: 12,
    letterSpacing: 1.2,
    fontWeight: "700",
  },
  inset: { backgroundColor: c.panel, borderRadius: 16, overflow: "hidden" },
  hairline: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  ledger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 56,
  },
  dateBlock: { width: 36, alignItems: "center" },
  dayNumber: {
    color: c.text,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  weekday: {
    color: c.muted,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    fontWeight: "600",
  },
  ledgerLines: { gap: 4 },
  duration: {
    color: c.muted,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
  },
  groupCard: {
    backgroundColor: c.panel,
    borderRadius: 16,
    borderLeftWidth: 3,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 4,
    gap: 8,
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 8,
  },
});
