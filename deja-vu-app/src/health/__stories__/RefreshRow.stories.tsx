import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { RefreshRow } from "../HealthPanel";
import { overviewPanel } from "./panel";

const meta = {
  title: "Overview/RefreshRow",
  component: RefreshRow,
  decorators: [overviewPanel],
  args: { label: "Updated 07:42", loading: false, onRefresh: () => {} },
} satisfies Meta<typeof RefreshRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Updated: Story = {};
export const Refreshing: Story = { args: { loading: true } };
export const PartialUpdate: Story = {
  args: { label: "Partial update · 07:42" },
};
/** Data read on an earlier day shows its date. */
export const EarlierDay: Story = { args: { label: "Updated 11 Jun · 21:15" } };
