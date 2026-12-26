import { expect, test } from "bun:test";
import { aiConsent, off, readConsent, saveConsent } from "../privacy";
import { connect } from "../client";
import { reportContextV2 } from "../../recall/reportContextV2";
import { fictionalNotes } from "../../../scripts/reportNotes";

const address = "https://fictional.local:3443";
const notes = aiConsent(true);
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
test("one choice covers reports and notes, with no upgrade from earlier permissions", async () => {
  const { vault, values } = setup();
  const { tokenKey } = await import("../origin");
  for (const prefix of ["reportConsent.v1.", "reportConsent.live.v2."])
    values.set(prefix + tokenKey(address), "notes");
  expect(await readConsent(address, vault)).toEqual(off);
  expect(aiConsent(true)).toEqual({ reports: true, notes: true });
  expect(aiConsent(false)).toEqual(off);
});
test("withdrawal removes all note text from fictional evidence", async () => {
  const { vault, run } = setup();
  await run("pair");
  expect(await readConsent(address, vault)).toEqual(off);
  const input = fictionalNotes();
  for (const choice of [notes, off]) {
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

test("Railway needs fresh consent and keeps the existing Dev note IDs without reimport", async () => {
  const { tokenKey } = await import("../origin");
  const { memoryChoice, saveMemoryChoice } = await import(
    "../../sync/permission"
  );
  const { vault } = setup();
  const railway = "https://fictional.up.railway.app";
  const original = {
    owner: tokenKey(address),
    scope: "90000000-0000-4000-8000-000000000001",
    mode: "on",
    backfill: false,
  };
  await saveMemoryChoice(vault, original);
  await saveConsent(address, vault, notes);
  expect(await readConsent(railway, vault)).toEqual(off);
  expect(await memoryChoice(vault)).toEqual(original);
  await saveConsent(railway, vault, notes, address);
  expect(await memoryChoice(vault)).toEqual({
    ...original,
    owner: tokenKey(railway),
  });
  await saveConsent(railway, vault, off, address);
  expect((await memoryChoice(vault)).mode).toBe("removing");
});

test("Railway adopts notes indexed through an earlier Mac address and its pending removal", async () => {
  const { tokenKey } = await import("../origin");
  const { memoryChoice, saveMemoryChoice } = await import(
    "../../sync/permission"
  );
  const { vault } = setup();
  const railway = "https://fictional.up.railway.app";
  const earlier = {
    owner: tokenKey("https://192.168.1.200:3443"),
    scope: "90000000-0000-4000-8000-000000000002",
    mode: "on",
  };
  await saveMemoryChoice(vault, earlier);
  await saveConsent(railway, vault, notes, address);
  expect(await memoryChoice(vault)).toEqual({
    ...earlier,
    owner: tokenKey(railway),
  });
  expect(await readConsent(railway, vault)).toEqual(notes);

  const other = setup().vault;
  await saveMemoryChoice(other, { ...earlier, mode: "removing" });
  await saveConsent(railway, other, notes, address);
  expect(await memoryChoice(other)).toEqual({
    ...earlier,
    mode: "removing",
    owner: tokenKey(railway),
  });

  const foreign = setup().vault;
  const elsewhere = {
    ...earlier,
    owner: tokenKey("https://other.up.railway.app"),
  };
  await saveMemoryChoice(foreign, elsewhere);
  await expect(saveConsent(railway, foreign, notes, address)).rejects.toThrow();
  expect(await memoryChoice(foreign)).toEqual(elsewhere);
  expect(await readConsent(railway, foreign)).toEqual(off);

  // Without a Mac in the build, consent never moves the index.
  const dev = setup().vault;
  await saveMemoryChoice(dev, earlier);
  await saveConsent(railway, dev, notes);
  expect(await memoryChoice(dev)).toEqual(earlier);
});
