import { expect, test } from "bun:test";
import { input, score } from "./compare";
import cases from "./fictional.json";

test("the two models see only fictional evidence and unlabelled claims", () => {
  expect(cases).toHaveLength(6);
  for (const [i, row] of cases.entries()) {
    const sent = JSON.parse(input(i));
    expect(Object.keys(sent)).toEqual(["evidence", "claims"]);
    expect(sent.evidence).toBe(row.evidence);
    expect(Object.values(sent.claims)).toEqual(row.claims.map((c) => c.text));
    const answers = Object.fromEntries(
      Object.keys(sent.claims).map((id) => [id, true]),
    );
    expect(score(i, answers).errors.map((e) => e.error)).toEqual([
      "fp",
      "fp",
      "fp",
    ]);
    for (const id of Object.keys(answers)) answers[id] = false;
    expect(score(i, answers).errors.map((e) => e.error)).toEqual([
      "fn",
      "fn",
      "fn",
    ]);
    expect(() => score(i, { ...answers, a: "false" })).toThrow();
    expect(() => score(i, { ...answers, g: true })).toThrow();
    expect(() => score(i, {})).toThrow();
  }
});
