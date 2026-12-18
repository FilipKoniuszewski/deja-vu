import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors } from "../../colors";
import { WorkoutFeedback } from "../WorkoutCheckIn";
import type { Feedback } from "../workout";

const session = {
  activity: "Cycling",
  start: +new Date(2026, 5, 11, 17, 30),
};
const stamp = "2026-06-11T19:10:00.000Z";
const rated: Feedback = {
  version: 2,
  status: "saved",
  satisfaction: "Satisfied",
  difficulty: "Harder than expected",
  note: "",
  recordedAt: stamp,
  updatedAt: stamp,
};
const legacy = {
  status: "saved" as const,
  feeling: "Better" as const,
  note: "Windy on the way back.",
  recordedAt: stamp,
  updatedAt: stamp,
};
const longNote =
  "Steady endurance ride with two short climbs. Legs felt flat for the first half hour, then settled. Fuelled every 40 minutes and finished without a drop in power.";

const meta = {
  title: "Check-in/WorkoutFeedback",
  component: WorkoutFeedback,
  args: {
    session,
    entry: null,
    busy: false,
    error: false,
    onRetry: () => {},
    onEdit: () => {},
    onSkip: () => {},
  },
  decorators: [
    (Story) => (
      <View
        style={{ backgroundColor: colors.panel, borderRadius: 16, padding: 14 }}
      >
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof WorkoutFeedback>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Prompt: Story = {};
export const Loading: Story = { args: { entry: undefined } };
export const ReadError: Story = { args: { error: true } };
export const Skipped: Story = { args: { entry: { status: "skipped" } } };
export const Rated: Story = { args: { entry: rated } };
export const RatedWithNote: Story = {
  args: { entry: { ...rated, note: "Felt strong on the climbs." } },
};
export const RatedWithLongNote: Story = {
  args: {
    entry: {
      ...rated,
      satisfaction: "Neutral",
      difficulty: "As expected",
      note: longNote,
    },
  },
};
export const EasierThanExpected: Story = {
  args: {
    entry: {
      ...rated,
      satisfaction: "Disappointed",
      difficulty: "Easier than expected",
    },
  },
};
/** A response from the earlier single-question check-in. */
export const LegacyResponse: Story = { args: { entry: legacy } };
