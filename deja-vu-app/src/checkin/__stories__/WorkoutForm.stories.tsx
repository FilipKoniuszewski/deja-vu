import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { WorkoutForm } from "../WorkoutCheckIn";
import type { Difficulty, Satisfaction } from "../workout";

// The editor opens in a page sheet on iPhone. Stories render it inline.
const meta = {
  title: "Check-in/WorkoutForm",
  component: WorkoutForm,
  args: {
    session: { activity: "Cycling", start: +new Date(2026, 5, 11, 17, 30) },
    satisfaction: null,
    difficulty: null,
    note: "",
    busy: false,
    saved: false,
    rated: false,
    onSatisfaction: () => {},
    onDifficulty: () => {},
    onNote: () => {},
    onCancel: () => {},
    onSave: () => {},
    onDelete: () => {},
  },
} satisfies Meta<typeof WorkoutForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  render: function Interactive(args) {
    const [satisfaction, rate] = useState<Satisfaction | null>(null);
    const [difficulty, choose] = useState<Difficulty | null>(null);
    const [note, setNote] = useState("");
    return (
      <WorkoutForm
        {...args}
        satisfaction={satisfaction}
        difficulty={difficulty}
        note={note}
        onSatisfaction={rate}
        onDifficulty={choose}
        onNote={setNote}
      />
    );
  },
};
export const Editing: Story = {
  args: {
    satisfaction: "Satisfied",
    difficulty: "Harder than expected",
    note: "Felt strong on the climbs.",
    saved: true,
    rated: true,
  },
};
/** Ratings added to a response from the earlier single-question check-in. */
export const AfterEarlierResponse: Story = {
  args: {
    legacy: { feeling: "Better", note: "Windy on the way back." },
    note: "Windy on the way back.",
    saved: true,
  },
};
export const Saving: Story = {
  args: { satisfaction: "Neutral", difficulty: "As expected", busy: true },
};
