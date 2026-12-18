import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { userEvent, within } from "storybook/test";
import { MorningCard } from "../MorningCheckIn";
import type { Entry, Scores } from "../morning";

const ratings: Scores = { energy: 4, soreness: 2, motivation: 5, rested: 3 };
const saved: Entry = {
  status: "saved",
  scores: ratings,
  note: "Slept well, legs a bit heavy after the long ride.",
  recordedAt: "2026-06-12T05:40:00.000Z",
  updatedAt: "2026-06-12T05:40:00.000Z",
};

const meta = {
  title: "Check-in/MorningCard",
  component: MorningCard,
  args: {
    entry: null,
    busy: false,
    error: "",
    history: false,
    onRetry: () => {},
    onEdit: () => {},
    onSkip: () => {},
  },
} satisfies Meta<typeof MorningCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Prompt: Story = {};
export const Loading: Story = { args: { busy: true } };
export const ReadError: Story = {
  args: { error: "Can’t read your check-in. Unlock your phone and retry." },
};
export const Skipped: Story = { args: { entry: { status: "skipped" } } };
export const SkippedInHistory: Story = {
  args: { entry: { status: "skipped" }, history: true },
};
export const Saved: Story = { args: { entry: saved } };
export const SavedExpanded: Story = {
  args: { entry: saved },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Morning check-in saved" }),
    );
  },
};
export const SavedInHistory: Story = {
  args: { entry: { ...saved, note: "" }, history: true },
  play: SavedExpanded.play,
};
