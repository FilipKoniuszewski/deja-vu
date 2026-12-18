import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { userEvent, within } from "storybook/test";
import { workouts } from "../../recall/__stories__/fixtures";
import { DataSources } from "../HealthPanel";
import { overviewPanel } from "./panel";

const night = +new Date(2026, 5, 11, 23, 5);
const at = (minutes: number) => night + minutes * 60000;

const meta = {
  title: "Overview/DataSources",
  component: DataSources,
  decorators: [overviewPanel],
  args: {
    day: {
      source: "Fictional Watch",
      intervals: [
        { start: at(0), end: at(205) },
        { start: at(220), end: at(467) },
      ],
      sleepingSource: "Fictional Watch",
      sleepingCount: 212,
      hrvSource: "Fictional Watch",
      count: 3,
      hrvReadings: [
        { time: at(95), ms: 61.24 },
        { time: at(260), ms: 66.8 },
        { time: at(410), ms: 63.05 },
      ],
      restingSource: "Fictional Watch",
      workouts,
    },
  },
} satisfies Meta<typeof DataSources>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Collapsed: Story = {};
export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Data sources" }));
  },
};
