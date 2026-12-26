import { expect, test } from "bun:test";
import { morningCollection } from "../morningIndex";
import { prepareMorningIndex } from "../prepare";

const name = "deja_vu_morning_notes_v1";
const params = { vectors: { size: 3072, distance: "Cosine" } };

test("create once and check dimensions on each run", async () => {
  let writes = 0;
  let reads = 0;
  const request = async (method: string, path: string, body?: unknown) => {
    if (path === name + "/exists" && method === "GET")
      return { exists: writes > 0 };
    expect(path).toBe(name);
    if (method === "PUT") {
      writes++;
      expect(body).toEqual(params);
      return true;
    }
    expect(method).toBe("GET");
    reads++;
    return { config: { params } };
  };
  expect(await prepareMorningIndex(request)).toBe("created");
  expect(await prepareMorningIndex(request)).toBe("verified");
  expect([writes, reads]).toEqual([1, 2]);
});

test("unknown state and incompatible collections never trigger a write", async () => {
  for (const state of [null, { exists: true }]) {
    const methods: string[] = [];
    await expect(
      prepareMorningIndex(async (method, path) => {
        methods.push(method);
        if (path.endsWith("/exists")) return state;
        return {
          config: { params: { vectors: { size: 3072, distance: "Dot" } } },
        };
      }),
    ).rejects.toThrow();
    expect(methods.every((method) => method === "GET")).toBe(true);
  }
});

test("only known Railway environments can select a note collection", () => {
  expect(morningCollection("development", true)).toBe(
    "deja_vu_morning_notes_dev_v1",
  );
  expect(morningCollection("production", true)).toBe(name);
  expect(morningCollection(undefined, false)).toBe(name);
  expect(() => morningCollection(undefined, true)).toThrow();
  expect(() => morningCollection("preview", true)).toThrow();
});
