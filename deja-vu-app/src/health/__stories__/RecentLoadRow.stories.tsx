import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { recentLoad } from "../../recall/__stories__/fixtures";
import { RecentLoadRow } from "../RecentLoadRow";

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
