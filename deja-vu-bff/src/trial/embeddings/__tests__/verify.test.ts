import { expect, test } from "bun:test";
import { miniPrompt, select, shortlist } from "../verify";
import { memories, trials } from "../verificationCases";
import * as original from "../cases";
import * as fresh from "../fresh";

const indices = [4, 3, 10, 0, 9];
const none = { A: "conflict", B: "other", C: "other", D: "other", E: "other" };

test("select the highest ranked accepted memory, including index zero, or abstain", () => {
  expect(select(indices, JSON.stringify(none)).selected).toBeNull();
  const verdict = { ...none, D: "match", E: "match" };
  expect(select(indices, JSON.stringify(verdict)).selected).toBe(0);
  expect(() => select(indices, '{"A":"match"}')).toThrow();
  expect(() =>
    select(indices, JSON.stringify({ ...none, F: "match" })),
  ).toThrow();
  expect(() =>
    select(indices, JSON.stringify({ ...none, A: "maybe" })),
  ).toThrow();
});

test("verification uses distinct texts unseen in either embedding trial", () => {
  const prior = new Set<string>([
    ...original.queries,
    ...original.pool,
    ...fresh.queries,
    ...fresh.pool,
  ]);
  const texts = [...memories, ...trials.map((row) => row.query)];
  expect(new Set(texts).size).toBe(texts.length);
  expect(texts.some((text) => prior.has(text))).toBe(false);
  expect(trials.filter((row) => row.target === null)).toHaveLength(8);
});

test("only IDs and vectors are persisted and unexpected IDs trigger cleanup", async () => {
  const calls: string[] = [];
  const vectors = [...memories, ...trials].map(() => Array(3072).fill(1));
  const run = shortlist(async (method, path, body) => {
    calls.push(method + " " + path);
    if (method === "POST")
      return trials.map(() => ({
        points: indices.map((id) => ({ id: String(id) })),
      }));
    if (path.includes("/points")) {
      const points = (body as { points: object[] }).points;
      expect(points.length).toBe(memories.length);
      expect(Object.keys(points[0]).sort()).toEqual(["id", "vector"]);
    }
    return true;
  }, vectors);
  await expect(run).rejects.toThrow("Invalid shortlist");
  expect(calls.at(-1)).toBe(calls[0].replace("PUT", "DELETE"));
});

test("mini sees only the current note and ordered candidate texts", () => {
  const prompt = miniPrompt(0, indices);
  expect(JSON.parse(prompt.input)).toEqual({
    current: trials[0].query,
    past: {
      A: memories[4],
      B: memories[3],
      C: memories[10],
      D: memories[0],
      E: memories[9],
    },
  });
  expect(prompt.format.strict).toBe(true);
  expect(prompt.format.schema.required).toEqual(["A", "B", "C", "D", "E"]);
});

test("reject incompatible embedding dimensions before any cloud write", async () => {
  const vectors = [...memories, ...trials].map(() => [1, 0]);
  let called = false;
  await expect(
    shortlist(async () => {
      called = true;
    }, vectors),
  ).rejects.toThrow("Invalid morning embedding batch");
  expect(called).toBe(false);
});
