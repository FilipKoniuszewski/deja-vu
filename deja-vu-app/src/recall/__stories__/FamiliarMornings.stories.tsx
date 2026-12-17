import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { FamiliarMornings } from "../FamiliarMornings";
import { matches, notes, report, scores, sessions } from "./fixtures";

const meta = {
  title: "Report/FamiliarMornings",
  component: FamiliarMornings,
  args: {
    matches,
    sessions,
    scores,
    notes,
    nextDay: report(1),
    // The app renders the full day here. Stories keep the memory card alone.
    renderDay: () => null,
  },
} satisfies Meta<typeof FamiliarMornings>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SeveralMemories: Story = {};
export const SingleMemory: Story = {
  args: { matches: matches.slice(0, 1), notes: new Map() },
};
