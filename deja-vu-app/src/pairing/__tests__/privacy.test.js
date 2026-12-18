import { expect, test } from "bun:test";
import { changeConsent, off, readConsent, saveConsent } from "../privacy";
import { connect } from "../client";
import { reportContextV2 } from "../../recall/reportContextV2";
import { fictionalNotes } from "../../../scripts/reportNotes";

const address = "https://fictional.local:3443";
const summaries = changeConsent(off, "reports", true);
const notes = changeConsent(summaries, "notes", true);
function setup() {
  const values = new Map();
  const vault = {
    read: async (k) => values.get(k) ?? null,
    save: async (k, v) => values.set(k, v),
    remove: async (k) => values.delete(k),
  };
  const run = (action, status = 201) =>
    connect(
      address,
      vault,
      async () => ({ status, json: async () => ({ token: "a".repeat(64) }) }),
      action,
      new AbortController().signal,
      "b".repeat(20),
    );
  return { values, vault, run };
}
test("no implicit note permission when report consent is granted again", () => {
  expect(changeConsent(off, "notes", true)).toEqual(off);
  expect(summaries).toEqual({ reports: true, notes: false });
  expect(notes).toEqual({ reports: true, notes: true });
  expect(changeConsent(notes, "notes", false)).toEqual(summaries);
  const disabled = changeConsent(notes, "reports", false);
  expect(disabled).toEqual(off);
  expect(changeConsent(disabled, "reports", true)).toEqual(summaries);
});
test("permissions persist independently and withdrawal removes all note text from fictional evidence", async () => {
  const { vault, run } = setup();
  await run("pair");
  expect(await readConsent(address, vault)).toEqual(off);
  const input = fictionalNotes();
  for (const choice of [summaries, notes, summaries, off]) {
    await saveConsent(address, vault, choice);
    const consent = await readConsent(address + "/", vault);
    expect(consent).toEqual(choice);
    expect(await readConsent("https://other.local", vault)).toEqual(off);
    const result = reportContextV2(input, consent);
    if (!choice.reports) expect(result).toBeNull();
    else
      expect(JSON.stringify(result.context).includes('"note":')).toBe(
        choice.notes,
      );
  }
  expect(await run("check", 204)).toBe("verified");
});
test("forgetting, revocation and pairing again never restore old permissions", async () => {
  for (const action of ["check", "forget"]) {
    const { vault, run, values } = setup();
    await run("pair");
    await saveConsent(address, vault, notes);
    expect(await run("check", 503)).toBe("offline");
    expect(await readConsent(address, vault)).toEqual(notes);
    await run(action, 401);
    expect(values.size).toBe(0);
    await run("pair");
    expect(await readConsent(address, vault)).toEqual(off);
  }
});
test("unknown stored settings stay off and storage failures are reported", async () => {
  const { vault } = setup();
  vault.read = async () => "true";
  expect(await readConsent(address, vault)).toEqual(off);
  const fail = async () => {
    throw Error("locked");
  };
  await expect(
    readConsent(address, { ...vault, read: fail }),
  ).rejects.toThrow();
  await expect(
    saveConsent(address, { ...vault, save: fail }, notes),
  ).rejects.toThrow();
  await expect(
    saveConsent(address, { ...vault, remove: fail }, off),
  ).rejects.toThrow();
});

test("preview and live permissions never cross pairing boundaries", async () => {
  const { preferenceKey, tokenKey } = await import("../origin");
  const { values, run } = setup();
  const key = tokenKey(address);
  const preview = preferenceKey(key, false);
  const live = preferenceKey(key, true);
  expect(live).not.toBe(preview);
  const old = "reportConsent.live.v1." + key;
  expect(live).not.toBe(old);
  for (const action of ["pair", "forget"]) {
    values.set(old, "notes");
    values.set(preview, "notes");
    values.set(live, "summaries");
    await run(action);
    expect(values.has(live) || values.has(preview) || values.has(old)).toBe(
      false,
    );
  }
});
