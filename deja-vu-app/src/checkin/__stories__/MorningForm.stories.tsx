import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { MorningForm } from "../MorningCheckIn";
import type { Scores } from "../morning";

const ratings: Scores = { energy: 4, soreness: 2, motivation: 5, rested: 3 };

// The editor opens in a page sheet on iPhone. Stories render it inline.
const meta = {
  title: "Check-in/MorningForm",
  component: MorningForm,
  args: {
    scores: {},
    note: "",
    busy: false,
    saved: false,
    onScore: () => {},
    onNote: () => {},
    onSave: () => {},
    onCancel: () => {},
    onDelete: () => {},
  },
} satisfies Meta<typeof MorningForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
/** Saving stays disabled until all four ratings are chosen. */
export const InProgress: Story = {
  render: function Interactive(args) {
    const [scores, setScores] = useState<Partial<Scores>>({
      energy: 4,
      soreness: 2,
    });
    const [note, setNote] = useState("");
    return (
      <MorningForm
        {...args}
        scores={scores}
        note={note}
        onScore={(id, n) => setScores((prev) => ({ ...prev, [id]: n }))}
        onNote={setNote}
      />
    );
  },
};
export const Editing: Story = {
  args: {
    scores: ratings,
    note: "Slept well, legs a bit heavy after the long ride.",
    saved: true,
  },
};
export const Saving: Story = { args: { scores: ratings, busy: true } };
