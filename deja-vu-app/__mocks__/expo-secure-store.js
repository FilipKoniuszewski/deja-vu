// Storybook replacement for the Keychain. Values live in memory and page
// stories reset them before each render.
import { secureValues } from "@fictional-health";

export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6;
export async function getItemAsync(key) {
  return secureValues.get(key) ?? null;
}
export async function setItemAsync(key, value) {
  secureValues.set(key, value);
}
export async function deleteItemAsync(key) {
  secureValues.delete(key);
}
