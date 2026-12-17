import type { StorybookConfig } from "@storybook/react-native-web-vite";

// Web rendering through react-native-web. Verify iOS rendering on a device.
const config: StorybookConfig = {
  stories: ["../src/**/__stories__/*.stories.tsx"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook/react-native-web-vite", options: {} },
};

export default config;
