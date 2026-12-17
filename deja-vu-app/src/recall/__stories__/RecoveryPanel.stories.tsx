import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import type { Scores } from "../../checkin/morning";
import { outcomes } from "../outcomes";
import { recoverySummary } from "../recovery";
import { RecoveryPanel } from "../RecoveryPanel";

// Fictional matched mornings, each paired with the following morning.
const date = (day: number) => +new Date(2026, 9, 1 + day);
const base: Scores = { energy: 3, motivation: 3, soreness: 3, rested: 3 };
function summary(rested: number[]) {
  const days = rested.map((_, i) => 2 * i);
  const scores = new Map<number, Scores>(
    days.flatMap((day, i) => [
      [date(day), base],
      [date(day + 1), { ...base, rested: rested[i], soreness: 2 }],
    ]),
  );
  const report = outcomes(
    days.map((day) => ({ date: date(day) })),
    [],
    date(30),
    1,
  );
  return recoverySummary(report, scores);
}
const recovery = (value: ReturnType<typeof summary> | null) => ({
  scores: undefined,
  notes: undefined,
  summary: value,
  loading: false,
  onRetry: () => {},
});

const meta = {
  title: "Report/RecoveryPanel",
  component: RecoveryPanel,
  args: { horizon: 1, recovery: recovery(summary([4, 4, 4, 3, 2])) },
} satisfies Meta<typeof RecoveryPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MostlyMoreRested: Story = {};
export const Varied: Story = {
  args: { recovery: recovery(summary([4, 3, 2, 4, 2, 3])) },
};
export const TooFewPairs: Story = {
  args: { recovery: recovery(summary([4, 2])) },
};
export const Loading: Story = {
  args: { recovery: { ...recovery(null), loading: true } },
};
export const ReadFailed: Story = { args: { recovery: recovery(null) } };
