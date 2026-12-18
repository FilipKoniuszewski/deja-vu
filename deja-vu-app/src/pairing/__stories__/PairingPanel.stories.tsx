import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PairingPanel } from "../PairingPanel";
const meta = {
  title: "Settings/Mac connection",
  component: PairingPanel,
  args: {
    origin: "https://training-mac.local:3443",
    state: "empty",
    busy: false,
    paired: false,
    run: () => {},
  },
} satisfies Meta<typeof PairingPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const EnterCode: Story = {};
export const Waiting: Story = { args: { busy: true } };
export const Expired: Story = { args: { state: "rejected" } };
export const Saved: Story = { args: { state: "saved", paired: true } };
export const Verified: Story = { args: { state: "verified", paired: true } };
export const Offline: Story = { args: { state: "offline", paired: true } };
export const Revoked: Story = { args: { state: "revoked" } };
export const Locked: Story = { args: { state: "storage" } };
export const SaveFailed: Story = { args: { state: "unsaved" } };
export const Invalid: Story = { args: { state: "invalid" } };
