import { test, expect } from "bun:test";
import { recall, verdicts } from "../recall";
import { pointId } from "../memory";
import { openStore } from "../store";
import { reportLimits } from "../limits";
import { verifier } from "../generate";

test("query by scoped point ID filters stale and foreign hits and charges only the bounded verdict", async () => {
  const store = openStore(":memory:");
  try {
    const token = store.pair(store.issueCode())!;
    const scope = crypto.randomUUID();
    const row = () => ({ id: crypto.randomUUID(), revision: 1 });
    const current = row(),
      a = row(),
      b = row();
    const hit = (r: typeof a, score?: number) => ({
      id: pointId(scope, r.id),
      payload: { revision: r.revision },
      ...(score !== undefined && { score }),
    });
    const search = { operation: "search", scope, current, candidates: [a, b] };
    const verify = {
      operation: "verify",
      current: "Słaby sen",
      candidates: ["Nie spałem"],
    };
    const limits = reportLimits({});
    const run = (data: object, auth = token) =>
      recall(
        new Request("https://example.test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ consent: "openai-v1", ...data }),
        }),
        store,
        {
          limits,
          key: "fake",
          cloud: async (_, path, body: any) => {
            if (path.endsWith("/points")) return [hit(current)];
            expect(body.query).toBe(hit(current).id);
            expect(body.filter.must[0].has_id).toEqual([hit(a).id, hit(b).id]);
            return {
              points: [
                hit({ ...b, revision: 2 }, 0.7),
                hit(row()),
                hit(a, 0.6),
              ],
            };
          },
          send: async (_, init) => {
            const body = JSON.parse(String(init.body));
            expect(body.store).toBe(false);
            expect(body.input).not.toContain(scope);
            expect(body.instructions).toContain("without quoting the notes");
            expect(body.text.format.schema.properties.A.required).toEqual([
              "verdict",
              "reason",
            ]);
            return Response.json({
              status: "completed",
              model: verifier,
              usage: { input_tokens: 10, output_tokens: 5 },
              output: [
                {
                  type: "message",
                  content: [
                    {
                      type: "output_text",
                      text: JSON.stringify({
                        A: {
                          verdict: "match",
                          reason: " Both describe\n poor sleep. ",
                        },
                      }),
                    },
                  ],
                },
              ],
            });
          },
        },
        auth,
      );
    expect((await run(search, "bad")).status).toBe(401);
    expect((await run({ ...search, consent: null })).status).toBe(400);
    expect((await run({ ...search, current: a })).status).toBe(400);
    expect(await (await run(search)).json()).toEqual({
      candidates: [{ ...a, score: 0.6 }],
    });
    expect(store.stats(0).usage.calls).toBe(0);
    expect(await (await run(verify)).json()).toEqual({
      index: 0,
      verdicts: [{ verdict: "match", reason: "Both describe poor sleep." }],
    });
    expect(store.stats(0).usage.calls).toBe(1);
    limits.monthlyNanoUsd = 0;
    expect((await run(verify)).status).toBe(429);
    expect(
      verdicts(
        JSON.stringify({
          A: { verdict: "other", reason: "Different symptom." },
          B: { verdict: "conflict", reason: "x".repeat(300) },
        }),
        2,
      ),
    ).toEqual([
      { verdict: "other", reason: "Different symptom." },
      { verdict: "conflict", reason: "x".repeat(240) },
    ]);
    expect(() =>
      verdicts('{"A":{"verdict":"match","reason":"Same."}}', 2),
    ).toThrow();
    expect(() => verdicts('{"A":"match"}', 1)).toThrow();
  } finally {
    store.close();
  }
});
