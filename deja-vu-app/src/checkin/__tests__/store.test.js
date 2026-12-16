import { expect, test, mock } from "bun:test";
import "../../__tests__/secureStoreMock";
import { localDay } from "../morning";
import { createMorningStore, morningRevision } from "../store";
const date = (i) => +new Date(2026, 2, 28 + i);
test("check-in writes notify Daily and include new entries for the same date only", async () => {
  const revision = morningRevision();
  const { subscribeMorning, checkInCutoff, writeMorning } =
    createMorningStore();
  const listener = mock(() => {});
  const off = subscribeMorning(listener);
  const day = localDay(new Date(date(0)));
  const refresh = new Date(date(0) + 7 * 3600000);
  const updated = new Date(+refresh + 1000);
  await writeMorning(day, {
    status: "saved",
    scores: { energy: 3, motivation: 3, soreness: 3, rested: 3 },
    note: "",
    recordedAt: updated.toISOString(),
    updatedAt: updated.toISOString(),
  });
  expect(checkInCutoff(day, refresh)).toEqual(updated);
  expect(checkInCutoff("2026-03-29", refresh)).toEqual(refresh);
  await writeMorning(day, null);
  expect(checkInCutoff(day, refresh)).toEqual(refresh);
  off();
  expect(morningRevision()).toBe(revision);
  expect(listener).toHaveBeenCalledTimes(2);
});
