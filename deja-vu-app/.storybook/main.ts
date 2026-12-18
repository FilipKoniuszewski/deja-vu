import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/react-native-web-vite";

// Web rendering through react-native-web. Verify iOS rendering on a device.
const config: StorybookConfig = {
  stories: ["../src/**/__stories__/*.stories.tsx"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook/react-native-web-vite", options: {} },
  // Mocks in __mocks__ are served at the replaced package's path, so they
  // reach the shared fictional history through an alias.
  viteFinal: (vite) => ({
    ...vite,
    resolve: {
      ...vite.resolve,
      alias: [
        ...(Array.isArray(vite.resolve?.alias)
          ? vite.resolve.alias
          : Object.entries(vite.resolve?.alias ?? {}).map(
              ([find, replacement]) => ({ find, replacement }),
            )),
        {
          find: "@fictional-health",
          replacement: fileURLToPath(
            new URL("../src/__stories__/fictionalHealth.ts", import.meta.url),
          ),
        },
      ],
    },
  }),
};

export default config;
