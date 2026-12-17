import { expect, test } from "bun:test";
import { compare, comparePrompts, metrics, selectedReports } from "../compare";

const usage = {
  input_tokens: 1000,
  input_tokens_details: { cached_tokens: 100 },
  output_tokens: 200,
  output_tokens_details: { reasoning_tokens: 120 },
};
const completed = {
  status: "completed",
  model: "fictional",
  usage,
  output: [
    { type: "reasoning" },
    {
      type: "message",
      content: [{ type: "output_text", text: "A short report." }],
    },
  ],
};

test("run two identical fictional prompts across three models with no data from the app store", async () => {
  const requests: { model: string; input: string; instructions: string }[] = [];
  const rows = [];
  for await (const row of compare("test-key", async (url, options) => {
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(options.redirect).toBe("error");
    const body = JSON.parse(String(options.body));
    expect(body).toMatchObject({
      store: false,
      max_output_tokens: 1024,
      reasoning: { effort: "low" },
    });
    expect(body.input).not.toMatch(
      /localDates|note|fictional-session|test-key/,
    );
    requests.push(body);
    return Response.json(completed);
  }))
    rows.push(row);
  expect(rows).toHaveLength(6);
  expect(rows.every((r) => r.report === "A short report.")).toBe(true);
  expect(new Set(requests.map((r) => r.instructions)).size).toBe(1);
  for (const start of [0, 3]) {
    const batch = requests.slice(start, start + 3);
    expect(new Set(batch.map((b) => b.model)).size).toBe(3);
    expect(new Set(batch.map((b) => b.input)).size).toBe(1);
    expect(JSON.parse(batch[0].input).context.similarMornings).toBe(
      start === 0 ? 3 : 8,
    );
  }
});

test("charge cached tokens separately and count reasoning once", () => {
  expect(metrics("gpt-6-luna", usage).estimatedUsd).toBeCloseTo(0.000191, 9);
  expect(() => metrics("gpt-6-luna", { ...usage, input_tokens: 10 })).toThrow();
});

test("stop on authorization or quota errors without logging secrets", async () => {
  for (const status of [401, 429]) {
    const rows = [];
    for await (const row of compare(
      "secret",
      async () => new Response("secret", { status }),
    ))
      rows.push(row);
    expect(rows).toHaveLength(1);
    expect(rows[0].issue).toBe("HTTP " + status);
    expect(JSON.stringify(rows)).not.toContain("secret");
  }
});

test("keep usage for incomplete, refused and oversized reports without returning the draft", async () => {
  for (const result of [
    { ...completed, status: "incomplete" },
    {
      ...completed,
      output: [{ type: "message", content: [{ type: "refusal" }] }],
    },
    {
      ...completed,
      output: [
        {
          type: "message",
          content: [{ type: "output_text", text: "long ".repeat(86) }],
        },
      ],
    },
  ]) {
    const { value } = await compare("test", async () =>
      Response.json(result),
    ).next();
    if (!value) throw new Error("Missing result");
    expect(value.issue).toBeDefined();
    expect(value.tokens?.output).toBe(200);
    expect(value.report).toBeUndefined();
  }
});

test("the extended trial sends each fixed scenario to the same three models", async () => {
  const prompts = new Map<string, Set<string>>();
  const transport = async (_url: string, options: RequestInit) => {
    const { model, input, instructions } = JSON.parse(String(options.body));
    const key = JSON.stringify([instructions, input]);
    const models = prompts.get(key) ?? new Set<string>();
    models.add(model);
    prompts.set(key, models);
    return Response.json(completed);
  };
  const names = new Set<string>();
  for await (const row of compare("test", transport, "scenarios")) {
    expect(row.issue).toBeUndefined();
    names.add(row.profile);
  }
  expect(names.size).toBe(6);
  expect(prompts.size).toBe(6);
  for (const models of prompts.values()) expect(models.size).toBe(3);
});

test("compare all three prompts on the same six inputs with balanced request order", async () => {
  const requests: { input: string; instructions: string; model: string }[] = [];
  const rows = [];
  for await (const row of comparePrompts("test", async (_, options) => {
    requests.push(JSON.parse(String(options.body)));
    return Response.json(completed);
  }))
    rows.push(row);
  expect(rows).toHaveLength(18);
  expect(requests.every((r) => r.model === "gpt-6.2-sol")).toBe(true);
  expect(new Set(requests.map((r) => r.instructions)).size).toBe(3);
  expect(new Set(requests.map((r) => r.input)).size).toBe(6);
  for (let i = 0; i < 18; i += 3) {
    expect(new Set(requests.slice(i, i + 3).map((r) => r.input)).size).toBe(1);
    expect(
      rows
        .slice(i, i + 3)
        .map((r) => r.variant)
        .sort(),
    ).toEqual(["A", "B", "C"]);
  }
  for (const v of ["A", "B", "C"]) {
    expect(rows.filter((r, i) => i % 3 === 0 && r.variant === v)).toHaveLength(
      2,
    );
  }
});

test("selected trial uses Sol C and keeps the sparse case local", async () => {
  let calls = 0;
  const rows = [];
  for await (const row of selectedReports("test", async (_, options) => {
    calls++;
    const body = JSON.parse(String(options.body));
    expect(body.model).toBe("gpt-6.2-sol");
    expect(body.instructions).toContain("professional endurance coach");
    expect(body.instructions).toContain("Never infer overlap");
    return Response.json(completed);
  }))
    rows.push(row);
  expect(calls).toBe(5);
  expect(rows.find((r) => r.profile === "missing")).toMatchObject({
    variant: "local",
    report: "8 similar mornings · 8 workouts",
  });
});
