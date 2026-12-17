import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Text } from "react-native";
import { colors } from "../colors";
import { Skeleton } from "../Skeleton";

const meta = {
  title: "Shared/Skeleton",
  component: Skeleton,
  args: {
    loading: true,
    label: "Loading",
    variant: "metric",
    children: <Text style={{ color: colors.text, fontSize: 15 }}>Loaded</Text>,
  },
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Metric: Story = {};
export const Report: Story = { args: { variant: "report" } };
export const Zones: Story = { args: { variant: "zones" } };
export const Loaded: Story = { args: { loading: false } };
