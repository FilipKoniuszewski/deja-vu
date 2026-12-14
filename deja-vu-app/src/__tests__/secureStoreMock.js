import { mock } from "bun:test";
export const values = new Map();
export const setItemAsync = mock(async (key, value) => values.set(key, value));
mock.module("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 42,
  getItemAsync: async (key) => values.get(key) ?? null,
  setItemAsync,
  deleteItemAsync: async (key) => values.delete(key),
}));
