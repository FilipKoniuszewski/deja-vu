import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Pressable, Text } from "react-native";
import { useState } from "react";
import { MorningExplorer } from "../MorningExplorer";
import { shiftDay } from "../../health/dayNavigation";
import { outcomes } from "../outcomes";
import type { ExplorerDay as Morning } from "../explorerDays";
export default {
  title: "Report/Similar mornings",
  tags: ["!autodocs"],
  parameters: { page: true },
} satisfies Meta;

const june = (day: number) => +new Date(2026, 5, day);
const reference = { date: june(12), minutes: 411, hrv: 63 };
// Fictional matches in the same order across scenarios. No outcome changes the order.
const history: Morning[] = [
  {
    date: june(8),
    sleep: 398,
    hrv: 61,
    resting: 49,
    nextHrv: 65,
    nextResting: 48,
    scores: { energy: 2, soreness: 3, motivation: 4, rested: 2 },
    nextScores: { energy: 3, soreness: 3, motivation: 4, rested: 3 },
    note: "Heavy legs. Not sure how the hills will feel.",
    workouts: [
      {
        sport: "Cycling",
        seconds: 60 * 75,
        intensity: "Hard",
        rating: "Harder than expected",
        satisfaction: "Satisfied",
        note: "The first climb was tough. Glad I finished the loop.",
      },
    ],
  },
  {
    date: june(6),
    sleep: 412,
    hrv: 64,
    resting: 51,
    nextHrv: 60,
    nextResting: 52,
    scores: { energy: 3, soreness: 3, motivation: 4, rested: 3 },
    nextScores: { energy: 4, soreness: 3, motivation: 4, rested: 4 },
    workouts: [
      {
        sport: "Swimming",
        seconds: 60 * 30,
        intensity: "Easy",
        rating: "As expected",
        satisfaction: "Satisfied",
      },
      {
        sport: "Running",
        seconds: 60 * 40,
        intensity: "Moderate",
        rating: "As expected",
        satisfaction: "Neutral",
      },
    ],
  },
  {
    date: june(3),
    sleep: 405,
    hrv: 59,
    resting: 50,
    nextHrv: null,
    nextResting: 53,
    scores: { energy: 2, soreness: 3, motivation: 4, rested: 2 },
    nextScores: { energy: 2, soreness: 3, motivation: 4, rested: 2 },
    note: "Legs still tired from yesterday.",
    workouts: [
      {
        sport: "Cycling",
        seconds: 60 * 55,
        intensity: "Hard",
        rating: "Harder than expected",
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
    scores: { energy: 2, soreness: 3, motivation: 4, rested: 2 },
    nextScores: { energy: 3, soreness: 3, motivation: 4, rested: 3 },
    workouts: [
      {
        sport: "Cycling",
        seconds: 60 * 90,
        intensity: "Moderate",
        rating: "Harder than expected",
      },
    ],
  },
  {
    date: june(-5),
    sleep: 415,
    hrv: 60,
    resting: 50,
    nextHrv: 62,
    nextResting: null,
    workouts: [{ sport: "Running", seconds: 60 * 35, intensity: "Easy" }],
  },
];
const health = history.map(
  ({ date, sleep, hrv, resting, nextHrv, nextResting, workouts }) => ({
    date,
    sleep,
    hrv,
    resting,
    nextHrv,
    nextResting,
    workouts: workouts.map(({ sport, seconds, intensity }) => ({
      sport,
      seconds,
      intensity,
    })),
  }),
);

function Explorer({
  days,
  failed = false,
  empty,
}: {
  days: Morning[];
  failed?: boolean;
  empty?: string;
}) {
  const [closed, close] = useState(false);
  const [error, setError] = useState(failed);
  if (closed)
    return (
      <Pressable accessibilityRole="button" onPress={() => close(false)}>
        <Text style={{ color: "white", padding: 24 }}>
          Explore similar mornings
        </Text>
      </Pressable>
    );
  const readings = days.flatMap((d) => [
    { date: d.date, hrv: d.hrv, resting: d.resting },
    { date: shiftDay(d.date, 1), hrv: d.nextHrv, resting: d.nextResting },
  ]);
  return (
    <MorningExplorer
      days={days}
      reference={reference}
      today
      report={outcomes(days, readings, reference.date, 1)}
      failed={error}
      loading={false}
      retry={() => setError(false)}
      available={empty === "No close matches" ? 10 : days.length}
      close={() => close(true)}
    />
  );
}
type Story = StoryObj<typeof Explorer>;
export const HealthKit: Story = {
  name: "01 · HealthKit only",
  render: () => <Explorer days={health} />,
};
export const FirstNote: Story = {
  name: "02 · One note",
  render: () => (
    <Explorer
      days={[
        {
          ...health[0],
          note: history[0].note,
          scores: { energy: 2, soreness: 3, motivation: 4, rested: 2 },
        },
        ...health.slice(1),
      ]}
    />
  ),
};
export const WithHistory: Story = {
  name: "03 · Notes and ratings",
  render: () => <Explorer days={history} />,
};
export const NoWorkouts: Story = {
  name: "04 · Readings only",
  render: () => <Explorer days={health.map((d) => ({ ...d, workouts: [] }))} />,
};
export const OneDay: Story = {
  name: "05 · One match",
  render: () => <Explorer days={[health[0]]} />,
};
export const NoMatch: Story = {
  name: "06 · No close matches",
  render: () => <Explorer days={[]} empty="No close matches" />,
};
export const NoHistory: Story = {
  name: "07 · No history",
  render: () => <Explorer days={[]} empty="No comparable mornings" />,
};
export const Retry: Story = {
  name: "08 · Read error",
  render: () => <Explorer days={health} failed />,
};

export const Ratings: Story = {
  name: "09 · Workout ratings only",
  render: () => (
    <Explorer
      days={health.map((d, i) => ({
        ...d,
        workouts: d.workouts.map((w, j) => ({
          ...w,
          rating: history[i].workouts[j].rating,
        })),
      }))}
    />
  ),
};
export const NoPairs: Story = {
  name: "10 · No next-day readings",
  render: () => (
    <Explorer
      days={health.map((d) => ({ ...d, nextHrv: null, nextResting: null }))}
    />
  ),
};
export const LongList: Story = {
  name: "11 · Twenty matches",
  render: () => (
    <Explorer
      days={[
        ...history,
        ...Array.from({ length: 14 }, (_, i) => ({
          ...health[i % health.length],
          date: june(-9 - 14 * i),
        })),
      ]}
    />
  ),
};
export const FeedbackOnly: Story = {
  name: "12 · Feedback without next-day readings",
  render: () => (
    <Explorer
      days={history.map((d) => ({
        ...d,
        nextScores: undefined,
        nextHrv: null,
        nextResting: null,
      }))}
    />
  ),
};

export const EnergyOnly: Story = {
  name: "13 · Morning ratings without next HRV",
  render: () => (
    <Explorer
      days={history.map((d, i) => ({
        ...d,
        nextHrv: null,
        nextResting: null,
        workouts: health[i].workouts,
      }))}
    />
  ),
};
