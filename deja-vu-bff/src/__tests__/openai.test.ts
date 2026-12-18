import { expect, test } from "bun:test";
import { metrics, requestReport, responseText } from "../openai";

test("Sol discounts cached input and counts reasoning only once", () => {
  const usage = {
    input_tokens: 1000,
    input_tokens_details: { cached_tokens: 100 },
    output_tokens: 200,
    output_tokens_details: { reasoning_tokens: 120 },
  };
  expect(metrics(usage).estimatedUsd).toBeCloseTo(0.00381, 9);
  expect(() => metrics({ ...usage, input_tokens: 10 })).toThrow();
  expect(() => metrics({ ...usage, output_tokens: 10 })).toThrow();
});

test("send one Sol request without redirects or credentials in the payload", async () => {
  const format = {
    type: "json_schema",
    name: "fixture",
    schema: { type: "object" },
    strict: true,
  } as const;
  let calls = 0;
  const response = await requestReport(
    async (url, init) => {
      calls++;
      expect(url).toBe("https://api.openai.com/v1/responses");
      expect(init.redirect).toBe("error");
      expect(JSON.parse(String(init.body))).toEqual({
        model: "gpt-6.2-sol",
        store: false,
        max_output_tokens: 1024,
        reasoning: { effort: "low" },
        text: { format },
        instructions: "brief",
        input: "fixture",
      });
      return new Response(null, { status: 429 });
    },
    "test-key",
    { instructions: "brief", input: "fixture", promptVersion: "test", format },
  );
  expect(response.status).toBe(429);
  expect(calls).toBe(1);
});

test("never publish partial or refused messages", () => {
  const text = { type: "output_text", text: "partial" };
  const result = { model: "gpt-6.2-sol", status: "completed" };
  expect(
    responseText({
      ...result,
      status: "incomplete",
      output: [{ type: "message", content: [text] }],
    }),
  ).toBeNull();
  expect(
    responseText({
      ...result,
      output: [{ type: "message", content: [text, { type: "refusal" }] }],
    }),
  ).toBeNull();
});
