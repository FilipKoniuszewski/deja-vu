import { expect, test } from "bun:test";
import { memoryHandler, type MemoryProvider } from "../memory";
import { reportLimits } from "../limits";
import { openStore } from "../store";
import { morningIndex } from "../../qdrant/morningIndex";

const scope = crypto.randomUUID();
const row = { id: crypto.randomUUID(), revision: 1, note: "Fikcyjna noc" };
const batch = {
  scope,
  operation: "upsert",
  consent: "openai-v1",
  items: [row],
};
const deletion = {
  scope,
  operation: "delete",
  items: [{ id: row.id, revision: 2 }],
};

function setup() {
  const store = openStore(":memory:");
  const token = store.pair(store.issueCode())!;
  const calls: string[] = [];
  const points = new Map<
    string,
    { id: string; vector: number[]; payload: { revision: number } }
  >();
  const provider: MemoryProvider = {
    key: "fictional",
    limits: reportLimits({}),
    send: async (url, init) => {
      expect(url).toBe("https://api.openai.com/v1/embeddings");
      expect(init.redirect).toBe("error");
      calls.push(String(init.body));
      const { input, model } = JSON.parse(String(init.body));
      return Response.json({
        model,
        usage: { total_tokens: 4 },
        data: input
          .map((_: string, index: number) => ({
            index,
            embedding: Array(3072).fill(index + 1),
          }))
          .reverse(),
      });
    },
    cloud: async (method, path, body) => {
      const data = body as any;
      if (path.endsWith("/points"))
        return data.ids.flatMap((id: string) =>
          points.has(id) ? [points.get(id)] : [],
        );
      if (method === "PUT")
        for (const point of data.points) points.set(point.id, point);
      else for (const id of data.points) points.delete(id);
      return { status: "completed" };
    },
  };
  const handler = memoryHandler(store, provider);
  const run = (data: unknown, auth = token) =>
    handler(
      new Request("https://localhost/v1/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
      auth,
    );
  return { store, calls, points, provider, run };
}

test("only paired, explicitly approved and bounded morning text may be embedded", async () => {
  const { store, run, calls } = setup();
  try {
    expect(await run(batch, "bad")).toBe(401);
    for (const invalid of [
      { ...batch, consent: undefined },
      { ...batch, day: "2026-12-19" },
      { ...batch, items: [row, row] },
      { ...batch, items: [{ ...row, note: " " }] },
      { ...batch, items: [{ ...row, note: "x".repeat(241) }] },
      { ...batch, items: [{ ...row, hrv: 1 }] },
      { ...deletion, items: [row] },
    ])
      expect(await run(invalid)).toBe(400);
    expect(calls).toHaveLength(0);
  } finally {
    store.close();
  }
});

test("retries reuse revisions, preserve input order, isolate installations and allow deletion without budget", async () => {
  const { store, run, calls, points, provider } = setup();
  const second = { ...row, id: crypto.randomUUID(), note: "Druga noc" };
  const upload = { ...batch, items: [row, second] };
  try {
    expect(await run(upload)).toBe(204);
    expect(await run(upload)).toBe(204);
    expect(calls.map((s) => JSON.parse(s))).toEqual([
      { model: morningIndex.model, input: [row.note, second.note] },
    ]);
    expect([...points.values()].map((p) => p.vector[0])).toEqual([1, 2]);
    for (const point of points.values()) {
      expect(Object.keys(point).sort()).toEqual(["id", "payload", "vector"]);
      expect(point.payload).toEqual({ revision: 1 });
      expect(point.id).not.toBe(row.id);
    }
    expect(store.stats(0).usage.costNanoUsd).toBe(520);
    expect(await run({ ...batch, items: [{ ...row, revision: 2 }] })).toBe(204);
    expect(await run(batch)).toBe(409);
    provider.limits.monthlyNanoUsd = 0;
    expect(await run({ ...batch, scope: crypto.randomUUID() })).toBe(429);
    expect(await run({ ...deletion, scope: crypto.randomUUID() })).toBe(204);
    expect(points.size).toBe(2);
    expect(await run(deletion)).toBe(204);
    expect(await run(deletion)).toBe(204);
    expect(points.size).toBe(1);
    expect(calls.length).toBe(2);
  } finally {
    store.close();
  }
});

test("unknown usage retains the budget hold and revocation prevents vector upload", async () => {
  const { store, run, provider, points } = setup();
  try {
    const send = provider.send;
    provider.send = async () => Response.json({});
    expect(await run(batch)).toBe(503);
    expect(store.stats(0).open.attempts).toBe(1);
    provider.send = async (...args) => {
      store.revokeAll();
      return send(...args);
    };
    expect(await run(batch)).toBe(401);
    expect(points.size).toBe(0);
    expect(store.stats(0).usage.calls).toBe(1);
  } finally {
    store.close();
  }
});
