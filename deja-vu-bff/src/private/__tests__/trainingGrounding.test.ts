import { test, expect } from "bun:test";
import { evidence } from "../writer";
import { writePrompt, draftEvidence, numericCheck } from "../structured";
import { requestSchema } from "../context";
import { noteTrialContext } from "../../../../deja-vu-app/scripts/reportNotes";

function sample() {
  return requestSchema.parse({
    id: crypto.randomUUID(),
    day: "2026-12-18",
    mode: "automatic",
    consent: { reports: true, notes: true, verification: true },
    context: noteTrialContext("twoSessions", true),
  }).context;
}
const selection = (training: unknown[]) =>
  JSON.stringify({ context: ["Today."], training, recovery: [], familiar: [] });
test("training accepts a selection only, never invented training structure or counts", () => {
  const facts = evidence(sample());
  for (const text of [
    "You rode base miles.",
    "You completed intervals.",
    "You were satisfied with 8 of 8.",
  ]) {
    expect(
      draftEvidence(
        selection([{ id: "difficulty", text }]),
        facts,
        true,
        false,
        true,
      ),
    ).toBeNull();
  }
  for (const id of ["overlap", "currentNote", "unknown", "rise"]) {
    expect(
      draftEvidence(selection([{ id }]), facts, true, false, true),
    ).toBeNull();
  }
  expect(writePrompt(facts, true, false, true).format.schema).toMatchObject({
    properties: {
      training: { items: { required: ["id"], additionalProperties: false } },
    },
  });
});

for (const intensity of ["Easy", "Moderate", "Hard"] as const)
  for (const estimated of [false, true])
    for (const id of ["difficulty", "satisfaction"])
      for (const count of [0, 3, 8]) {
        test(`rating facts · ${intensity} · estimated ${estimated} · ${id} · ${count}/8`, () => {
          const c = sample();
          const t = c.training!;
          t.intensity = intensity;
          if (estimated) t.coverage.reasons.push("estimated");
          t.difficulty = {
            "As expected": 8 - count,
            "Easier than expected": 0,
            "Harder than expected": count,
          };
          t.satisfaction = {
            Satisfied: count,
            Neutral: 8 - count,
            Disappointed: 0,
          };
          t.harderAndSatisfied = count;
          const facts = evidence(c);
          const result = draftEvidence(
            selection([{ id }]),
            facts,
            true,
            false,
            true,
          )!;
          const sentence = result.items.find((i) => i.section === "training")!;
          expect(sentence.text).toContain(count + " of 8");
          expect(sentence.text).toContain("7 similar mornings");
          expect(sentence.text).toContain(
            { Easy: "low", Moderate: "moderate", Hard: "high" }[intensity] +
              " average HR zone",
          );
          expect(sentence.text.includes("estimated")).toBe(estimated);
          expect(sentence.text).not.toMatch(
            /interval|base |easy workout|hard workout|steady|recovery ride/i,
          );
          expect(numericCheck(sentence, result.facts)).toBe(true);
        });
      }

test("a planned duration in a note cannot validate a completed duration", () => {
  const c = sample();
  c.reference.note = "Planning a 50 minute ride.";
  const facts = evidence(c);
  expect(
    numericCheck(
      { id: "s1", section: "context", text: "You rode for 50 min." },
      facts,
    ),
  ).toBe(false);
  expect(
    numericCheck(
      { id: "s2", section: "training", text: "You rode for 50 min." },
      facts,
    ),
  ).toBe(false);
});
