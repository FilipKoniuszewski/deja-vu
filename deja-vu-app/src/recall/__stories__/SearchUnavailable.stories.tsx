import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { SearchUnavailable } from "../SimilarMornings";

const meta = {
  title: "Report/SearchUnavailable",
  component: SearchUnavailable,
  args: {
    day: { partial: true, refreshedAt: new Date(2026, 5, 12, 6, 40) },
    today: true,
  },
} satisfies Meta<typeof SearchUnavailable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SleepInProgress: Story = {};
export const IncompleteSleep: Story = { args: { today: false } };
export const MissingHrv: Story = {
  args: { day: { partial: false, refreshedAt: new Date(2026, 5, 12, 8) } },
};
