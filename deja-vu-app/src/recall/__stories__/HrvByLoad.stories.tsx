import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { userEvent, within } from "storybook/test";
import { HrvByLoad, HrvByLoadSkeleton } from "../HrvByLoad";
import { loadGroups } from "./fixtures";

const meta = {
  title: "Report/HrvByLoad",
  component: HrvByLoad,
  args: { groups: loadGroups() },
} satisfies Meta<typeof HrvByLoad>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Collapsed: Story = {};
export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "HRV by load" }));
  },
};
export const Loading: Story = { render: () => <HrvByLoadSkeleton /> };
