import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { SearchAction } from "../SimilarMornings";

const meta = {
  title: "Report/SearchAction",
  component: SearchAction,
  args: { today: false, busy: false, failed: false, onPress: () => {} },
} satisfies Meta<typeof SearchAction>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Earlier dates search on demand. */
export const EarlierDate: Story = {};
/** Today the action closes the morning report card. */
export const Today: Story = { args: { today: true } };
