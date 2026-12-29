import { expect, test } from "bun:test";
import { createReportSession } from "../reportSession";
import { tokenKey } from "../../pairing/origin";
import { saveConsent, off } from "../../pairing/privacy";
import { noteTrialContext } from "../../../scripts/reportNotes";

const address = "https://fictional.local:3443";
const date = new Date().setHours(0, 0, 0, 0);
const consent = { reports: true, notes: false };
const today = ["You logged 6 h 5 min of sleep."];
const history = [
  "You found 5 of 8 rated hard workouts across 7 days harder than expected.",
];
const shown = today[0] + "\n\n" + history[0];
const answer = (id) => ({ id, similarMornings: 8, today, history });
async function setup(storage) {
  const values = new Map([[tokenKey(address), "a".repeat(64)]]);
  const vault = {
    read: async (k) => values.get(k) ?? null,
    save: async (k, v) => values.set(k, v),
    remove: async (k) => values.delete(k),
  };
  await saveConsent(address, vault, consent);
  const calls = [];
  const config = {
    identity: "private identifier",
    status: 200,
    valid: true,
    probes: [],
    reply: answer,
  };
  const send = async (url, init) => {
    if (init.method === "GET") {
      config.probes.push({ url, init });
      return { status: (await config.probe?.(init.signal)) ?? 204 };
    }
    const payload = JSON.parse(init.body);
    calls.push({ url, init, payload });
    await config.wait?.();
    if (!config.status) throw Error("offline");
    return {
      status: config.status,
      json: async () => config.reply(payload.id),
    };
  };
  const create = () =>
    createReportSession(
      address,
      vault,
      send,
      () => crypto.randomUUID(),
      storage,
    );
  let session = create();
  const run = (opts = {}) =>
    session.run({
      date,
      mode: "automatic",
      signal: new AbortController().signal,
      current: () => config.valid,
      loading: () => {},
      build: async (consent) => ({
        identity: config.identity,
        context: noteTrialContext("twoSessions", consent.notes),
      }),
      ...opts,
    });
  const peek = (opts = {}) =>
    session.peek({
      date,
      signal: new AbortController().signal,
      current: () => config.valid,
      ...opts,
    });
  return {
    run,
    peek,
    values,
    vault,
    calls,
    config,
    restart: () => {
      session = create();
    },
    clear: session.clear,
  };
}
test("a current report is reused, an edit requires manual regeneration and restart never resends automatically", async () => {
  const { run, values, calls, config, restart } = await setup();
  expect(await run()).toEqual({ status: "ready", text: shown });
  expect((await run()).text).toBe(shown);
  expect(calls).toHaveLength(1);
  const { init, url, payload } = calls[0];
  expect(payload.consent.verification).toBe(true);
  expect(url).toBe(address + "/v1/reports");
  expect(init).toMatchObject({
    method: "POST",
    redirect: "error",
    credentials: "omit",
    headers: { Authorization: "Bearer " + "a".repeat(64) },
  });
  expect(Object.keys(payload).sort()).toEqual([
    "consent",
    "context",
    "day",
    "id",
    "mode",
  ]);
  expect(init.body).not.toMatch(
    /private identifier|localDates|localWorkouts|"note"/,
  );
  expect(JSON.stringify([...values])).not.toContain("logged");
  config.identity = "edited";
  expect(await run()).toEqual({ status: "changed" });
  expect((await run({ mode: "manual" })).text).toBe(shown);
  expect(calls[1].payload.mode).toBe("manual");
  expect(calls[1].payload.id).not.toBe(payload.id);
  restart();
  expect(await run()).toEqual({ status: "changed" });
  expect(calls).toHaveLength(2);
});
test("an unreachable server retries only on reopening, with the original id", async () => {
  const { run, config, calls, restart } = await setup();
  config.status = 0;
  expect((await run()).status).toBe("offline");
  expect(calls).toHaveLength(1);
  restart();
  config.status = 200;
  expect((await run()).status).toBe("ready");
  expect(calls[0].payload.id).toBe(calls[1].payload.id);
});
test("ignore stale, aborted, mismatched and malformed responses", async () => {
  for (const mode of ["edit", "abort", "wrong id", "bad format", "withdraw"]) {
    const { run, config, clear } = await setup();
    const controller = new AbortController();
    config.wait = () => {
      if (mode === "edit") config.valid = false;
      if (mode === "abort") controller.abort();
      if (mode === "withdraw") clear();
    };
    if (mode === "wrong id") config.reply = () => answer("wrong");
    if (mode === "bad format")
      config.reply = (id) => ({ ...answer(id), history: [] });
    const value = await run({ signal: controller.signal });
    expect(value?.text).toBeUndefined();
  }
});
test("no requests for history, missing evidence, disabled reports or missing pairing", async () => {
  const { run, calls, vault, values, config } = await setup();
  await run({ date: date - 86400000 });
  await run({ build: async () => null });
  values.delete(tokenKey(address));
  await run();
  values.set(tokenKey(address), "b".repeat(64));
  await saveConsent(address, vault, off);
  await run();
  expect(config.probes).toHaveLength(0);
  expect(calls).toHaveLength(0);
});
test("server limits and failed validation keep local copy, revocation clears credentials", async () => {
  for (const [status, expected] of [
    [429, "limit"],
    [502, "rejected"],
    [401, undefined],
  ]) {
    const { run, config, values, calls } = await setup();
    config.status = status;
    expect((await run())?.status).toBe(expected);
    if (status === 401) expect(values.has(tokenKey(address))).toBe(false);
    expect((await run())?.status).toBe(expected);
    expect(calls).toHaveLength(1);
  }
});

test("a stale count or malformed response keeps the local summary", async () => {
  for (const bad of [
    { similarMornings: 9 },
    { today: [null] },
    { history: ["a\nb"] },
    { today: Array(8).fill("a") },
  ]) {
    const { run, config } = await setup();
    config.reply = (id) => ({ ...answer(id), ...bad });
    expect(await run()).toEqual({ status: "rejected" });
    expect(await run()).toEqual({ status: "rejected" });
  }
});

test("a rejection stays with its snapshot and a manual success replaces it", async () => {
  const { run, calls, config, clear } = await setup();
  config.status = 502;
  expect(await run()).toEqual({ status: "rejected" });
  config.identity = "edited";
  expect(await run()).toEqual({ status: "changed" });
  config.status = 200;
  expect(await run({ mode: "manual" })).toEqual({
    status: "ready",
    text: shown,
  });
  expect(await run()).toEqual({ status: "ready", text: shown });
  clear();
  expect(await run()).toEqual({ status: "changed" });
  expect(calls).toHaveLength(2);
});

test("turning off notes and editing the check-in each require a fresh manual report", async () => {
  const { run, calls, config, vault } = await setup();
  await saveConsent(address, vault, { reports: true, notes: true });
  config.reply = (id) => ({
    ...answer(id),
    today: ["You mentioned low motivation after work."],
  });
  expect((await run()).text).toContain("after work");
  expect(calls[0].init.body).toContain('"note"');

  await saveConsent(address, vault, consent);
  expect(await run()).toEqual({ status: "changed" });
  config.reply = answer;
  expect((await run({ mode: "manual" })).text).toBe(shown);
  expect((await run()).text).toBe(shown);

  config.identity = "late edit";
  const build = async ({ notes }) => ({
    identity: config.identity,
    context: noteTrialContext("lateEdit", notes),
  });
  expect(await run({ build })).toEqual({ status: "changed" });
  expect((await run({ build, mode: "manual" })).status).toBe("ready");
  expect(calls.map(({ payload }) => payload.mode)).toEqual([
    "automatic",
    "manual",
    "manual",
  ]);
  expect(new Set(calls.map(({ payload }) => payload.id)).size).toBe(3);
  for (const { init, payload } of calls.slice(1)) {
    expect(payload.consent.notes).toBe(false);
    expect(init.body).not.toContain('"note"');
  }
  expect(calls[2].payload.context.laterCheckIn.updatedLocalTime).toBe("16:20");
});

test("only verified current reports enter history once and storage failure keeps the report", async () => {
  const saved = [];
  const { run, config, calls } = await setup(async () => ({
    save: async (row) => {
      if (saved.length) throw Error("disk");
      saved.push(row);
    },
  }));
  const writer = { model: "fictional", promptVersion: "V2" };
  config.reply = (id) => ({ ...answer(id), writer });
  config.status = 502;
  expect((await run()).status).toBe("rejected");
  expect(saved).toHaveLength(0);
  config.status = 200;
  const result = await run({ mode: "manual" });
  expect(result.versionId).toBe(calls[1].payload.id);
  expect(await run()).toEqual(result);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    ...writer,
    id: result.versionId,
    text: shown,
  });
  config.identity = "updated";
  expect(await run({ mode: "manual" })).toEqual({
    status: "ready",
    text: shown,
    unsaved: true,
  });
  expect(calls).toHaveLength(3);
});

test("recall runs only after consent and the automatic cache gate, with a safe fallback", async () => {
  for (const mode of [
    "ready",
    "offline",
    "revoked",
    "cancel",
    "declined",
    "no permission",
  ]) {
    const { run, vault, calls, config, clear } = await setup();
    if (mode !== "no permission")
      await saveConsent(address, vault, { reports: true, notes: true });
    let lookups = 0;
    const recall = async (note, exchange, signal) => {
      lookups++;
      expect(note).toBeTruthy();
      if (mode === "offline") throw Error("Index offline");
      if (mode === "cancel") {
        clear();
        expect(signal.aborted).toBe(true);
        return;
      }
      if (mode === "revoked") {
        config.status = 401;
        await exchange({ operation: "search" });
        return;
      }
      if (mode === "declined") return;
      return { recalled: { note: "Fikcyjne wspomnienie" } };
    };
    const result = await run({ recall });
    if (mode === "cancel" || mode === "revoked") {
      expect(result).toBeUndefined();
      expect(calls.filter((c) => c.url.endsWith("/reports"))).toHaveLength(0);
      continue;
    }
    expect(result.status).toBe("ready");
    expect(await run({ recall })).toEqual(result);
    expect(calls).toHaveLength(1);
    expect(lookups).toBe(mode === "no permission" ? 0 : 1);
    expect(calls[0].payload.context.recalled?.note).toBe(
      mode === "ready" ? "Fikcyjne wspomnienie" : undefined,
    );
  }
});

test("each saved version keeps its memory check, including a failed search", async () => {
  const rows = [];
  const { run, vault, config } = await setup(async () => ({
    save: async (row) => rows.push(row),
  }));
  await saveConsent(address, vault, { reports: true, notes: true });
  config.reply = (id) => ({
    ...answer(id),
    writer: { model: "fictional", promptVersion: "V2" },
  });
  const check = {
    outcome: "verified",
    candidates: [{ day: "2026-12-01", score: 0.5, verdict: "other" }],
  };
  for (const recall of [
    async () => ({ check }),
    async () => {
      throw Error("Index offline");
    },
    async () => undefined,
  ])
    await run({ mode: "manual", recall });
  expect(rows.map((r) => r.memory)).toEqual([
    check,
    { outcome: "failed" },
    undefined,
  ]);
});

test("reopen the last saved report today without dispatching, including after an edit or a restart", async () => {
  const rows = [];
  const { run, restart, vault, config, calls } = await setup(async () => ({
    save: async (row) => rows.push(row),
    latest: async (day) => rows.findLast((r) => r.day === day),
  }));
  await saveConsent(address, vault, { reports: true, notes: true });
  config.reply = (id) => ({
    ...answer(id),
    writer: { model: "fictional", promptVersion: "V2" },
  });
  await run();
  await run({ mode: "manual" });
  const { id: versionId, savedAt: restoredAt } = rows[1];
  const expected = { status: "changed", text: shown, versionId, restoredAt };
  config.identity = "fresh measurements";
  expect(await run()).toEqual(expected);
  restart();
  expect(await run({ build: async () => null })).toEqual(expected);
  rows.pop();
  expect((await run()).versionId).toBe(rows[0].id);
  rows.pop();
  expect(await run()).toEqual({ status: "changed" });
  expect(calls).toHaveLength(2);
});

test("sectioned reports keep their headings across restart and omit empty sections", async () => {
  const { reportSections } = await import("../reportSections");
  let saved;
  const { run, restart, vault, config, calls } = await setup(async () => ({
    save: async (row) => {
      saved = row;
    },
    latest: async () => saved,
  }));
  await saveConsent(address, vault, { reports: true, notes: true });
  config.reply = (id) => ({
    id,
    similarMornings: 8,
    context: today,
    training: history,
    recovery: [],
    familiar: [],
    writer: { model: "fictional", promptVersion: "C-sections-1" },
  });
  const result = await run();
  expect(reportSections(result.text)).toEqual({
    context: today[0],
    sections: [{ title: "Training", body: history[0] }],
  });
  expect(reportSections(shown).sections).toEqual([
    { title: "Looking back", body: history[0] },
  ]);
  restart();
  expect((await run()).text).toBe(result.text);
  expect(calls).toHaveLength(1);
});

test("reject mixed, empty or ungrounded report sections", async () => {
  for (const bad of [
    { today },
    { training: [] },
    { training: ["a\nb"] },
    { recovery: null },
    { familiar: ["An unrelated day."] },
    { context: ["a", "b"] },
  ]) {
    const { run, config } = await setup();
    config.reply = (id) => ({
      id,
      similarMornings: 8,
      context: today,
      training: history,
      recovery: [],
      familiar: [],
      ...bad,
    });
    expect(await run()).toEqual({ status: "rejected" });
  }
});

test("a local look shows today's saved report or announces the first one, without sending", async () => {
  const rows = [];
  const { run, peek, restart, vault, config, calls, values } = await setup(
    async () => ({
      save: async (row) => rows.push(row),
      latest: async (day) => rows.findLast((r) => r.day === day),
    }),
  );
  await saveConsent(address, vault, { reports: true, notes: true });
  config.reply = (id) => ({
    ...answer(id),
    writer: { model: "fictional", promptVersion: "V2" },
  });
  // Nothing written today yet: the first automatic report is on its way.
  expect(await peek()).toEqual({ status: "loading" });
  expect(calls).toHaveLength(0);
  const first = await run();
  expect(await peek()).toEqual(first);
  restart();
  const [{ id: versionId, savedAt: restoredAt }] = rows;
  const saved = { status: "changed", text: shown, versionId, restoredAt };
  expect(await peek()).toEqual(saved);
  // The full check then agrees, so the card does not change under the reader.
  expect(await run()).toEqual(saved);
  // A finished attempt without a saved report leaves the local summary.
  rows.pop();
  restart();
  expect(await peek()).toBeUndefined();
  expect(calls).toHaveLength(1);

  expect(await peek({ date: date - 864e5 })).toBeUndefined();
  config.valid = false;
  expect(await peek()).toBeUndefined();
  config.valid = true;
  await saveConsent(address, vault, off);
  values.delete("daily.v1." + tokenKey(address));
  expect(await peek()).toBeUndefined();
  await saveConsent(address, vault, { reports: true, notes: true });
  values.delete(tokenKey(address));
  expect(await peek()).toBeUndefined();
  expect(calls).toHaveLength(1);
});

test("a local look keeps earlier reports private once notes are off, and waits out an unfinished attempt", async () => {
  const rows = [{ id: "v1", day: "", text: shown, savedAt: 1 }];
  const { run, peek, vault, config, calls } = await setup(async () => ({
    save: async (row) => rows.push(row),
    latest: async () => rows[0],
  }));
  config.status = 0;
  expect(await run()).toEqual({ status: "offline" });
  expect(calls).toHaveLength(1);
  expect(await peek()).toEqual({ status: "loading" });
  await saveConsent(address, vault, { reports: true, notes: true });
  expect(await peek()).toMatchObject({ status: "changed", versionId: "v1" });
  expect(calls).toHaveLength(1);
});

test("Daily reopens the exact local date index without sending it or recalculating it", async () => {
  const { Database } = await import("bun:sqlite");
  const { adapter } = await import("../../__tests__/sqliteAdapter");
  const { openHistory } = await import("../../history/store");
  const { shiftDay } = await import("../../health/dayNavigation");
  const { localDay } = await import("../../checkin/morning");
  const db = new Database(":memory:");
  try {
    const historyStore = await openHistory(adapter(db));
    const { run, peek, restart, vault, config, calls } = await setup(
      async () => historyStore,
    );
    await saveConsent(address, vault, { reports: true, notes: true });
    const localDates = new Map(
      Array.from({ length: 8 }, (_, i) => [
        "m" + (i + 1),
        shiftDay(date, -i - 2),
      ]),
    );
    config.reply = (id) => ({
      id,
      similarMornings: 8,
      context: today,
      training: history,
      recovery: ["Your HRV rose on 3 of 6 paired mornings."],
      familiar: [],
      writer: { model: "fictional", promptVersion: "C-sections-2" },
    });
    const first = await run({
      build: async () => ({
        identity: "first",
        context: noteTrialContext("twoSessions", true),
        localDates,
      }),
    });
    expect(first.sources.Training[0].days).toHaveLength(8);
    expect(first.sources.Recovery[0].days).toHaveLength(6);
    for (const d of localDates.values())
      expect(JSON.stringify(calls[0].payload)).not.toContain(
        localDay(new Date(d)),
      );
    localDates.clear();
    restart();
    expect((await peek()).sources).toEqual(first.sources);
    expect((await run()).sources).toEqual(first.sources);
    expect(calls).toHaveLength(1);
  } finally {
    db.close();
  }
});

test("a capped automatic attempt permits repeated explicit updates without automatic retries", async () => {
  const { run, calls, config } = await setup();
  config.status = 429;
  expect((await run()).status).toBe("limit");
  expect((await run()).status).toBe("limit");
  config.status = 200;
  for (let i = 0; i < 6; i++)
    expect((await run({ mode: "manual" })).text).toBe(shown);
  expect((await run()).text).toBe(shown);
  expect(calls.map((c) => c.payload.mode)).toEqual([
    "automatic",
    ...Array(6).fill("manual"),
  ]);
});

test("an unreachable device check sends no context and leaves automatic generation available", async () => {
  const { config, run, calls, values } = await setup();
  config.probe = () => {
    throw Error("offline");
  };
  expect(await run()).toEqual({ status: "offline" });
  expect(config.probes[0]).toMatchObject({
    url: address + "/v1/device",
    init: {
      method: "GET",
      headers: { Authorization: "Bearer " + "a".repeat(64) },
    },
  });
  expect(config.probes[0].init.body).toBeUndefined();
  expect(values.has("daily.v1." + tokenKey(address))).toBe(false);
  expect(calls).toHaveLength(0);
  config.probe = undefined;
  expect((await run()).status).toBe("ready");
  await run();
  expect(config.probes).toHaveLength(2);
});

test("a stalled device check times out without losing pairing", async () => {
  const { config, run, calls, values } = await setup();
  config.probe = (signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", reject));
  expect(await run()).toEqual({ status: "offline" });
  expect(values.has(tokenKey(address))).toBe(true);
  expect(calls).toHaveLength(0);
});

test("a revoked device cannot send a report", async () => {
  const { config, run, calls, values } = await setup();
  config.probe = () => 401;
  expect(await run()).toBeUndefined();
  expect(values.has(tokenKey(address))).toBe(false);
  expect(calls).toHaveLength(0);
});

test("a deliberate lack of a relevant comparison is a valid report without source links", async () => {
  const { run, calls, config } = await setup();
  config.reply = (id) => ({
    id,
    similarMornings: 8,
    limited: true,
    context: today,
    training: [],
    recovery: [],
    familiar: [],
  });
  expect(await run()).toEqual({
    status: "ready",
    text:
      today[0] + "\n\nNo close comparison stood out among 8 similar mornings.",
  });
  expect(calls[0].init.headers["X-Report-Format"]).toBe("focus-v2");
});

test("limited responses cannot contain historical claims, mixed formats or an empty context", async () => {
  const { reportText, reportSections } = await import("../reportSections");
  const input = {
    ...noteTrialContext("twoSessions", false),
    similarMornings: 1,
  };
  const limited = {
    id: "r",
    similarMornings: 1,
    limited: true,
    context: today,
    training: [],
    recovery: [],
    familiar: [],
  };
  const render = (patch) =>
    reportText({ ...limited, ...patch }, "r", input, new Map(), date);
  expect(reportSections(render({})).sections).toEqual([
    {
      title: "Looking back",
      body: "The one similar morning offered no clear comparison for today.",
    },
  ]);
  for (const patch of [
    { context: [] },
    { limited: false },
    { limited: undefined },
    { similarMornings: 2 },
    { training: history },
    { recovery: history },
    { familiar: history },
    { familiarSource: "m1" },
    { day7: history },
    { day3: history },
    { today, history },
  ])
    expect(render(patch)).toBeUndefined();
});

test("local search is opt-in, runs after validation and never expands the POST body", async () => {
  const { run, vault, calls, config } = await setup();
  let hits = 0;
  const local = async (_raw, draft) => {
    hits++;
    return { text: draft.text + " LOCAL_ONLY" };
  };
  await run({ mode: "manual", local });
  expect(hits).toBe(0);
  await saveConsent(address, vault, { reports: true, notes: true });
  config.reply = () => answer("wrong-id");
  await run({ mode: "manual", local });
  expect(hits).toBe(0);
  config.reply = answer;
  const result = await run({ mode: "manual", local });
  expect(hits).toBe(1);
  expect(result.text).toContain("LOCAL_ONLY");
  expect(calls.at(-1).init.headers["X-Report-Sections"]).toBe("1");
  expect(calls.at(-1).init.headers["X-Local-Search"]).toBe("1");
  expect(calls.at(-1).init.body).not.toContain("LOCAL_ONLY");
  expect(
    (
      await run({
        mode: "manual",
        local: async () => {
          throw Error();
        },
      })
    ).text,
  ).toBe(shown);
});

test("zero harder ratings describe the actual difficulty split without inventing four easy experiences", async () => {
  const { run, config } = await setup();
  const context = noteTrialContext("twoSessions", false);
  const training = context.training;
  Object.assign(training, {
    intensity: "Easy",
    ratedDays: 4,
    coverage: { total: 4, reasons: [] },
    difficulty: {
      "Easier than expected": 1,
      "As expected": 3,
      "Harder than expected": 0,
    },
    sources: ["m1", "m2", "m3", "m4"],
    harderAndSatisfied: 0,
    satisfaction: { Satisfied: 4, Neutral: 0, Disappointed: 0 },
  });
  const body =
    "Across 4 distinct matched mornings, you rated 0 of 4 easy workouts as harder than expected.";
  config.reply = (id) => ({
    id,
    similarMornings: context.similarMornings,
    context: ["Today."],
    training: [body],
    recovery: ["Paired readings."],
    familiar: [],
  });
  const get = async () =>
    (
      await run({
        mode: "manual",
        build: async () => ({ context, identity: "test" }),
      })
    ).text;
  expect(await get()).toContain(
    "3 felt as expected and 1 felt easier than expected.",
  );
  training.difficulty["Easier than expected"] = 0;
  training.difficulty["As expected"] = 4;
  training.coverage.reasons = ["estimated"];
  const text = await get();
  expect(text).toContain("All 4");
  expect(text).toContain("estimated");
  expect(text).toContain("Recovery\nPaired readings.");
  expect(text).not.toContain("0 of 4");
});

test("the no-note path only enriches verified reports, with no history in the network request", async () => {
  const { run, calls, config } = await setup();
  let hits = 0;
  const recorded = async (draft) => {
    hits++;
    return { ...draft, text: draft.text + " LOCAL_DURATION" };
  };
  config.reply = () => answer("wrong-id");
  await run({ mode: "manual", recorded });
  expect(hits).toBe(0);
  config.reply = answer;
  expect((await run({ mode: "manual", recorded })).text).toContain(
    "LOCAL_DURATION",
  );
  expect(calls.at(-1).init.body).not.toContain("LOCAL_DURATION");
  expect(calls.at(-1).init.headers["X-Local-Search"]).toBeUndefined();
  expect(
    (
      await run({
        mode: "manual",
        recorded: async () => {
          throw Error();
        },
      })
    ).text,
  ).toBe(shown);
});

test("replacing a report cancels its pending comparison and saves only the new version", async () => {
  const saved = [];
  const { run, config } = await setup(async () => ({
    save: async (row) => saved.push(row),
  }));
  config.reply = (id) => ({
    ...answer(id),
    writer: { model: "fictional", promptVersion: "V2" },
  });
  const started = Promise.withResolvers();
  const first = run({
    mode: "manual",
    recorded: (_draft, _limited, signal) => {
      started.resolve(signal);
      return new Promise((resolve) =>
        signal.addEventListener("abort", () => resolve({ text: "Stale" })),
      );
    },
  });
  const child = await started.promise;
  const latest = await run({ mode: "manual" });
  expect(await first).toBeUndefined();
  expect(child.aborted).toBe(true);
  expect(latest.text).toBe(shown);
  expect(saved.map((row) => row.id)).toEqual([latest.versionId]);
});

test("local comparison diagnostics stay with the saved version and discard unfinished selections", async () => {
  const saved = [];
  const { run, config, calls } = await setup(async () => ({
    save: async (r) => saved.push(r),
  }));
  const trace = {
    training: "verified",
    recovery: "unavailable",
    familiar: "omitted",
  };
  config.reply = (id) => ({
    ...answer(id),
    trace,
    writer: { model: "fictional", promptVersion: "V2" },
  });
  await run({
    mode: "manual",
    recorded: async (draft, _limited, _signal, explain) => {
      explain("pairs", 0);
      return draft;
    },
  });
  expect(saved[0].audit.training.checks).toEqual([{ code: "pairs", count: 0 }]);
  await run({
    mode: "manual",
    recorded: async (_draft, _limited, _signal, explain) => {
      explain("duration");
      throw Error("private");
    },
  });
  expect(saved[0].audit.training.comparison).toBe("completed");
  expect(saved[1].audit.training.comparison).toBe("failed");
  expect(saved[1].audit.training.checks).toBeUndefined();
  expect(calls.every((c) => !c.init.body.includes('"checks"'))).toBe(true);
  const { auditLines, readAudit } = await import("../../history/reportAudit");
  const audit = readAudit(JSON.stringify(saved[0]));
  expect(auditLines(audit).at(-1)).toContain("minimum 3) · 0");
  for (const bad of [
    { code: "private" },
    { code: "pairs", count: -1 },
    { code: "__proto__" },
    { code: "heart", count: 999 },
  ]) {
    audit.training.checks = [bad];
    const restored = readAudit(JSON.stringify({ audit }));
    expect(restored.training).toEqual({
      reason: "verified",
      comparison: "completed",
    });
  }
});

test("omitted Recovery uses current paired mornings after local Training, with only the contributing dates", async () => {
  const { shiftDay } = await import("../../health/dayNavigation");
  const { localDay } = await import("../../checkin/morning");
  const saved = [];
  const { run, config } = await setup(async () => ({
    save: async (row) => saved.push(row),
  }));
  const context = noteTrialContext("twoSessions", false);
  const { hrv, ratings } = context.nextMorning;
  const localDates = new Map(
    Array.from({ length: 8 }, (_, i) => [
      "m" + (i + 1),
      shiftDay(date, -i - 2),
    ]),
  );
  const trace = {
    training: "omitted",
    recovery: "omitted",
    familiar: "omitted",
  };
  const day = (id) => localDay(new Date(localDates.get(id)));
  const draft = {
    text: today[0] + "\n\nTraining\nLocal comparison.",
    sources: {
      Training: [{ metric: "recorded", days: ["m1", "m2", "m3"].map(day) }],
    },
  };
  const get = (question = "none", local = draft) => {
    config.reply = (id) => ({
      id,
      similarMornings: 8,
      context: today,
      ...(trace.training === "omitted"
        ? { limited: true, training: [] }
        : { training: history }),
      recovery: [],
      familiar: [],
      search: { question },
      trace,
      writer: { model: "fictional", promptVersion: "V2" },
    });
    return run({
      mode: "manual",
      build: async () => ({ identity: "current", context, localDates }),
      recorded: async (original) => local ?? original,
    });
  };
  // Three rises out of six do not constitute a majority.
  expect((await get()).text).toBe(draft.text);
  hrv.sources.pop();
  hrv.coverage.total--;
  hrv.lower--;
  // Both sets have five pairs, but only four mornings in common.
  const baseline = hrv.relativeToPrior28Days;
  expect((await get()).text).not.toContain("%");
  baseline.sources = hrv.sources.toReversed();
  baseline.meanAfterPercent = 1.75;
  const full = await get();
  expect(full.text).toContain("+1.8%");
  expect(full.sources.Recovery).toEqual([
    { metric: "hrv", days: hrv.sources.map(day) },
  ]);
  baseline.sources[0] = baseline.sources[1];
  expect((await get()).text).not.toContain("%");
  delete hrv.relativeToPrior28Days;
  const result = await get();
  expect(result.text).toContain(draft.text + "\n\nRecovery\n");
  expect(result.text).toContain("3 of 5");
  expect(result.sources.Training).toEqual(draft.sources.Training);
  const days = hrv.sources.map(day);
  expect(result.sources.Recovery).toEqual([{ metric: "hrv", days }]);
  expect(saved.at(-1).audit.recovery).toEqual({
    reason: "omitted",
    local: "added",
  });
  const only = await get("none", null);
  expect(only.text).toBe(result.text.replace(draft.text, today[0]));
  const existing = { text: draft.text + "\n\nRecovery\nPaired readings." };
  expect((await get("none", existing)).text).toBe(existing.text);
  const memory = "\n\nSomething familiar\nEarlier\nA swim.";
  const enriched = await get("none", { text: draft.text + memory });
  expect(enriched.text).toBe(result.text + memory);
  const skipped = { ...draft, skipped: ["recovery"] };
  expect((await get("none", skipped)).text).toBe(draft.text);
  trace.training = "verified";
  expect((await get("loadHrv7")).text).toBe(draft.text);
  trace.recovery = "rejected";
  expect((await get()).text).toBe(draft.text);
  trace.recovery = "omitted";
  const rested = ratings.find((r) => r.metric === "rested");
  delete rested.withHrv.relativeToPrior;
  rested.withHrv.byChange.higher = { better: 0, same: 0, worse: 3 };
  rested.worse++;
  rested.better--;
  const paired = await get();
  expect(paired.text).toContain("less rested");
  expect(paired.sources.Recovery).toEqual([{ metric: "joint", days }]);
  // The endpoint, the joint observation and HRV must all cover the same dates.
  hrv.relativeToPrior28Days = { ...baseline, sources: [...hrv.sources] };
  expect((await get()).text).toContain("+1.8%");
  const original = hrv.sources;
  hrv.sources = [...original.slice(1), "different"];
  expect((await get()).text).not.toContain("%");
  hrv.sources = original;
  localDates.delete(hrv.sources[0]);
  expect((await get()).text).toBe(draft.text);
});
