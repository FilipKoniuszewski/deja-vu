import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { expect, userEvent, within } from "storybook/test";
import { Settings } from "../Settings";
import { sourceDay } from "./fixtures";
import { resetStore, secureValues } from "../../__stories__/fictionalHealth";
import { tokenKey, preferenceKey } from "../../pairing/origin";
const address = "https://training-mac.local:3443";

const meta = {
  title: "Settings/Navigation",
  component: Settings,
  beforeEach: () => {
    secureValues.clear();
  },
  parameters: { page: true },
  args: {
    address,
    back: "Daily",
    close: () => {},
    day: sourceDay,
  },
} satisfies Meta<typeof Settings>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Home: Story = {};
export const ReportCoverage: Story = {
  beforeEach: () => resetStore(),
  play: async ({ canvas }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Report coverage" }),
    );
    await canvas.findByText("Possible duplicate groups");
  },
};
export const NoMac: Story = { args: { address: undefined, day: undefined } };
export const Sources: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Data sources" }));
    await expect(canvas.getByText("3 samples")).toBeVisible();
  },
};
export const Connection: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Mac connection" }),
    );
    await expect(await canvas.findByText("Pair iPhone")).toBeVisible();
  },
};

export const Paired: Story = {
  beforeEach: () => {
    const key = tokenKey(address);
    secureValues.set(key, "a".repeat(64));
    secureValues.set(preferenceKey(key), "notes");
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Mac connection" }),
    );
    await expect(await canvas.findByText("AI privacy")).toBeVisible();
  },
};
