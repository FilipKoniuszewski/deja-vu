import { expect, test } from "bun:test";

// Isolate the module cache and __DEV__ just as separate iOS launches do.
for (const [mode, label] of [
  ["dev", "Deja Vu Dev"],
  ["embedded", "Deja Vu · Built-in"],
  ["ota", "Deja Vu · OTA · abcdef0"],
]) {
  test(`iOS settings label on ${mode} launch`, () => {
    const result = Bun.spawnSync(
      [
        process.execPath,
        "-e",
        `
      import { mock } from "bun:test";
      globalThis.__DEV__ = ${mode === "dev"};
      mock.module("expo-updates", () => {
        if (__DEV__) throw Error("Cannot find native module ExpoUpdates");
        return { isEmbeddedLaunch: ${mode === "embedded"}, updateId: "abcdef0123" };
      });
      console.log(require("./releaseLabel.ios.ts").releaseLabel);
    `,
      ],
      { cwd: import.meta.dir + "/.." },
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString().trim()).toBe(label);
  });
}
