import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { sourceDay } from "./fixtures";
import { DataSources } from "../DataSources";

const meta = {
  title: "Settings/Data sources",
  component: DataSources,
  args: { day: sourceDay },
} satisfies Meta<typeof DataSources>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Readings: Story = {};
export const BeforeFirstRead: Story = { args: { day: undefined } };
export const NoReadings: Story = {
  args: {
    day: {
      ...sourceDay,
      source: "",
      intervals: [],
      hrvSource: "",
      hrvReadings: [],
      sleepingSource: "",
      restingSource: "",
      workouts: [],
      count: 0,
      sleepingCount: 0,
    },
  },
};
