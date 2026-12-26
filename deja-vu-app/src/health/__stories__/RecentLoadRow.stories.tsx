import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { recentLoad } from "../../recall/__stories__/fixtures";
import { RecentLoadRow } from "../RecentLoadRow";
import { resetStore } from "../../__stories__/fictionalHealth";
import { screen, userEvent } from "storybook/test";
import { WeekEntry } from "../../training/SimilarWeeks";
import { readLoadRecords, trainingIndex } from "../workouts";
import { dailyLoad, lookback } from "../recentLoad";
import { historyDays } from "../../training/match";
import { shiftDay } from "../dayNavigation";

const meta = {
  title: "Health/RecentLoadRow",
  component: RecentLoadRow,
  args: { load: recentLoad },
} satisfies Meta<typeof RecentLoadRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recorded: Story = {};
export const Loading: Story = { args: { load: undefined } };
export const Unavailable: Story = { args: { load: null } };
export const MissingHeartRate: Story = {
  args: {
    load: {
      ...recentLoad,
      week: { ...recentLoad.week, measured: 0, points: null, complete: false },
    },
  },
};
export const NoWorkouts: Story = {
  args: {
    load: {
      ...recentLoad,
      week: { ...recentLoad.week, sessions: 0, points: 0 },
    },
  },
};

export const PartialEstimate: Story = {
  args: {
    load: {
      ...recentLoad,
      week: {
        ...recentLoad.week,
        sessions: 7,
        measured: 6,
        complete: false,
        estimated: true,
      },
    },
  },
};

/** The seven-day window ends on Tuesday. The comparison covers Mon–Sun. */
export const CalendarWeek: Story = {
  loaders: [
    async () => {
      resetStore();
      const day = +new Date(2026, 5, 10);
      const signal = new AbortController().signal;
      const [records, index] = await Promise.all([
        readLoadRecords(shiftDay(day, -lookback), day, signal),
        trainingIndex(shiftDay(day, -historyDays), day, signal),
      ]);
      return { daily: dailyLoad(day, records), index, day };
    },
  ],
  render: (_, { loaded: { daily, index, day } }) => (
    <WeekEntry daily={daily} index={index} day={day} />
  ),
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByText(/1–7 Jun/));
    await screen.findByText("Training time · Mon–Sun");
  },
};
