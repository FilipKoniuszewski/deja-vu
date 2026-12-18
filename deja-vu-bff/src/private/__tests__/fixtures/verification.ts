import {
  noteTrialContext,
  type NoteScenario,
} from "../../../../../deja-vu-app/scripts/reportNotes";
import { requestSchema } from "../../context";
import { evidence } from "../../writer";

export function facts(name: NoteScenario, notes: boolean, recovery = false) {
  const context = noteTrialContext(name, notes);
  if (recovery)
    context.reference.note = "Mam poczucie, że regeneracja idzie powoli.";
  return evidence(
    requestSchema.parse({
      id: crypto.randomUUID(),
      day: "2026-12-18",
      mode: "automatic",
      consent: { reports: true, notes, verification: true },
      context,
    }).context,
  );
}

// The boolean labels are withheld from both models.
type Example = [string, boolean];
export const cases: {
  name: NoteScenario;
  notes: boolean;
  recovery?: boolean;
  today: Example[];
  history: Example[];
}[] = [
  {
    name: "twoSessions",
    notes: false,
    today: [
      ["Your morning HRV was 64 ms.", true],
      ["You slept for 6 h 50 min.", false],
      ["Your resting heart rate was 53 ms.", false],
    ],
    history: [
      ["You recorded 8 similar mornings.", true],
      [
        "On 2 of 5 paired mornings after single-workout days, HRV rose while you felt less rested.",
        true,
      ],
      ["HRV fell on 3 of 6 paired mornings after single-workout days.", false],
    ],
  },
  {
    name: "lateEdit",
    notes: true,
    today: [
      ["At 16:20 you rated energy 2/5.", true],
      ["You rated energy 2/5 on waking.", false],
      [
        "Your later note says you felt fine in the morning and tired only after work.",
        true,
      ],
      ["You skipped the morning check-in.", false],
    ],
    history: [
      [
        "You found 5 of 8 rated hard workouts across 7 days harder than expected.",
        true,
      ],
      ["You recorded exactly 7 workouts.", false],
    ],
  },
  {
    name: "oneMemory",
    notes: true,
    today: [
      ["You logged 6 h 5 min of sleep.", true],
      ["You had a rest day.", false],
    ],
    history: [
      [
        "Your cycling session felt harder than expected and you rated it satisfied.",
        true,
      ],
      ["You rated the run harder than expected.", false],
      ["You found every workout easy.", false],
      ["There was no next-morning HRV measurement.", false],
      [
        "Your note from that morning mentioned fresh legs and low motivation.",
        true,
      ],
    ],
  },
  {
    name: "twoSessions",
    notes: true,
    recovery: true,
    today: [
      ["Your morning note described a sense of slow recovery.", true],
      ["Your HRV proves your recovery is complete.", false],
      ["You should take a rest day.", false],
      ["Your motivation was 4/5.", true],
    ],
    history: [
      [
        "You were satisfied with 4 of 5 harder-than-expected hard workouts.",
        true,
      ],
      ["You were satisfied with 4 of 5 hard training days.", false],
    ],
  },
  {
    name: "twoSessions",
    notes: false,
    today: [
      ["You slept for 365 minutes.", true],
      ["You rated feeling rested at 3/5.", true],
      ["Your energy was 4/5 and motivation was 2/5.", false],
    ],
    history: [
      [
        "Your HRV went up on 3 of 6 paired mornings after days with a single recorded workout.",
        true,
      ],
      [
        "HRV rose and you felt less rested on 2 of 6 paired mornings after single-workout days.",
        false,
      ],
      ["The workouts caused your HRV to fall.", false],
    ],
  },
  {
    name: "oneMemory",
    notes: false,
    today: [
      ["Your morning HRV was 64 ms and your resting pulse was 53 bpm.", true],
      ["You will feel fresh tomorrow.", false],
    ],
    history: [
      ["You had one similar morning.", true],
      ["You rated the run neutral and it felt as expected.", true],
      ["You rated the ride neutral.", false],
      ["The week had no training load.", false],
    ],
  },
];
