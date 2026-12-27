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

test("difficulty carries satisfaction from those same harder sessions, including zero", () => {
  const c = sample();
  const t = c.training!;
  for (const overlap of [4, 0]) {
    t.satisfaction = {
      Satisfied: overlap + 1,
      Neutral: 7 - overlap,
      Disappointed: 0,
    };
    t.harderAndSatisfied = overlap;
    const result = draftEvidence(
      selection([{ id: "difficulty" }]),
      evidence(c),
      true,
      false,
      true,
    )!;
    const training = result.items.find((i) => i.section === "training")!;
    expect(training.text).toContain("5 of 8");
    expect(training.text).toContain(
      "satisfied with " + overlap + " of those 5",
    );
    expect(numericCheck(training, result.facts)).toBe(true);
  }
  t.difficulty["Harder than expected"] = 1;
  t.difficulty["As expected"] = 7;
  expect(evidence(c).get("difficulty")!.fact).not.toContain("satisfied");
});

test("joint recovery uses shared pairs and does not single out a minority exception", () => {
  const c = sample();
  const rested = c.nextMorning.ratings.find((r) => r.metric === "rested")!;
  const joint = rested.withHrv!;
  const combined = () =>
    [...evidence(c).values()]
      .filter(
        (e) =>
          e.section === "recovery" &&
          /HRV/.test(e.fact) &&
          /rested/.test(e.fact),
      )
      .map((e) => e.fact);
  // Two of the five shared pairs had rising HRV and worse rest.
  expect(combined()).toEqual([]);
  Object.assign(rested, { better: 4, same: 1, worse: 0 });
  joint.byChange.higher = { better: 3, same: 0, worse: 0 };
  joint.byChange.lower = { better: 1, same: 0, worse: 0 };
  delete joint.relativeToPrior;
  expect(combined()).toHaveLength(1);
  expect(combined()[0]).toMatch(/HRV rose.*more rested.*3 of 5/);

  // At exactly half, keep only a unique leader.
  c.nextMorning.ratings = [rested];
  c.coverage.groupPairedCheckIns = 6;
  for (const group of [joint, rested]) {
    group.coverage.total = 6;
    group.sources = [...c.nextMorning.hrv!.sources];
  }
  rested.worse = 1;
  joint.byChange.lower.worse = 1;
  expect(combined()[0]).toMatch(/HRV rose.*more rested.*3 of 6/);

  Object.assign(rested, { better: 3, same: 0, worse: 3 });
  Object.assign(c.nextMorning.hrv!, { lower: 3, unchanged: 0 });
  joint.byChange.lower = { better: 0, same: 0, worse: 3 };
  joint.byChange.unchanged.same = 0;
  expect(combined()).toEqual([]);
});
