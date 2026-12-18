import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ReadHealthButton } from "../HealthPanel";
import { overviewPanel } from "./panel";

const meta = {
  title: "Overview/ReadHealthButton",
  component: ReadHealthButton,
  decorators: [overviewPanel],
  args: { loading: false, onPress: () => {} },
} satisfies Meta<typeof ReadHealthButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstRead: Story = {};
export const Reading: Story = { args: { loading: true } };
