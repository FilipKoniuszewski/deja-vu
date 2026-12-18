import Constants from "expo-constants";
import { Platform } from "react-native";

// HealthKit needs the iOS development build. Storybook replaces this module.
export const healthSupported =
  Platform.OS === "ios" && Constants.executionEnvironment !== "storeClient";
