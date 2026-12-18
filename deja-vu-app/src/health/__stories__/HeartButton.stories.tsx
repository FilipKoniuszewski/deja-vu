import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { HeartButton } from "../WorkoutHeart";

const meta = {
  title: "Workouts/HeartButton",
  component: HeartButton,
  args: { session: { averageHR: 146, maximumHR: 183 }, onPress: () => {} },
} satisfies Meta<typeof HeartButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithStatistics: Story = {};
export const AverageOnly: Story = {
  args: { session: { averageHR: 146, maximumHR: null } },
};
export const WithoutStatistics: Story = {
  args: { session: { averageHR: null, maximumHR: null } },
};
