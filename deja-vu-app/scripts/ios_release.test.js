import { expect, test } from "bun:test";
import { releaseKind } from "./ios_release";
const config = require("../app.config.js");

test("first release and native or unknown changes always require a rebuild", () => {
  expect(releaseKind("", ["src/a.ts"])).toBe("native");
  for (const path of [
    "bun.lock",
    "app.json",
    "modules/a.swift",
    "assets/brand/icon.png",
    "new-plugin",
  ]) {
    expect(releaseKind("base", ["App.tsx", path])).toBe("native");
  }
  expect(releaseKind("base", ["src/health/card.tsx", "assets/a.png"])).toBe(
    "ota",
  );
});

test("development stays offline and production binds a specific runtime", () => {
  const env = process.env;
  const keys = ["DEJAVU_PROJECT_ID", "DEJAVU_IOS_RUNTIME"];
  const old = keys.map((k) => env[k]);
  try {
    keys.forEach((k) => delete env[k]);
    expect(config({ config: {} }).updates.enabled).toBe(false);
    env.DEJAVU_PROJECT_ID = "00000000-0000-0000-0000-000000000001";
    expect(() => config({ config: {} })).toThrow();
    env.DEJAVU_IOS_RUNTIME = "a".repeat(40);
    const app = config({ config: {} });
    expect(app.runtimeVersion).toBe("a".repeat(40));
    expect(app.updates.requestHeaders["expo-channel-name"]).toBe("production");
  } finally {
    keys.forEach((key, i) =>
      old[i] === undefined ? delete env[key] : (env[key] = old[i]),
    );
  }
});
