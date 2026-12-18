import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { standard, swimFallback } from "../intensity";
import type { Boundaries, Interval } from "../zones";
import { ZoneDistribution } from "../ZoneDistribution";

// Fictional one-hour ride: minutes spent at each heart rate.
const minutes = (rate: number, count: number): Interval => ({
  rate,
  milliseconds: count * 60_000,
});
const zones: Boundaries = [130, 145, 160, 172];
const ride = [
  minutes(120, 12),
  minutes(138, 20),
  minutes(152, 18),
  minutes(166, 7),
  minutes(178, 3),
];
const covered = (intervals: Interval[]) =>
  intervals.reduce((sum, item) => sum + item.milliseconds, 0);

const meta = {
  title: "Workouts/ZoneDistribution",
  component: ZoneDistribution,
  args: {
    seconds: 3600,
    policy: standard,
    intervals: ride,
    zones,
    coverage: covered(ride),
  },
} satisfies Meta<typeof ZoneDistribution>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ride: Story = {};

const swim = [minutes(125, 15), minutes(140, 12), minutes(150, 6)];
export const EstimatedSwim: Story = {
  args: {
    seconds: 3000,
    policy: { ...swimFallback, gap: 90 },
    intervals: swim,
    coverage: covered(swim),
  },
};

const sparse = [minutes(140, 20)];
export const InsufficientCoverage: Story = {
  args: { intervals: sparse, coverage: covered(sparse) },
};
/** Covered time exceeds the recorded duration, so zones stay without estimates. */
export const InconsistentDuration: Story = { args: { seconds: 3000 } };
