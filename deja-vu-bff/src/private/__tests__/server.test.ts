import { Database } from "bun:sqlite";
import { importNotes } from "../../../../deja-vu-app/src/sync/import";
import { morningSync } from "../../../../deja-vu-app/src/sync/store";
import {
  openHistory,
  type SQL,
} from "../../../../deja-vu-app/src/history/store";
import { createReportSession } from "../../../../deja-vu-app/src/recall/reportSession";
import { saveConsent } from "../../../../deja-vu-app/src/pairing/privacy";
import { tokenKey } from "../../../../deja-vu-app/src/pairing/origin";
import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { servePrivate } from "../server";
import { openStore } from "../store";
import { connect } from "../../../../deja-vu-app/src/pairing/client";
import { noteTrialContext } from "../../../../deja-vu-app/scripts/reportNotes";
import { localDay, reportLimits } from "../limits";
import { handle } from "../../api";

test("private routes require TLS, a trusted certificate and a valid pairing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dejavu-tls-"));
  const store = openStore(":memory:");
  const bind = { hostname: "127.0.0.1", port: 0 };
  try {
    expect(
      handle(new Request("http://localhost/v1/pair", { method: "POST" }))
        .status,
    ).toBe(404);
    expect(() => servePrivate(store, { ...bind, cert: "", key: "" })).toThrow();
    writeFileSync(
      join(dir, "test.cnf"),
      `[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=localhost
[ext]
subjectAltName=IP:127.0.0.1
`,
    );
    execFileSync(
      "openssl",
      [
        "req",
        "-new",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-config",
        "test.cnf",
        "-keyout",
        "key.pem",
        "-out",
        "cert.pem",
      ],
      { cwd: dir, stdio: "ignore" },
    );
    const cert = readFileSync(join(dir, "cert.pem"), "utf8");
    const server = servePrivate(store, {
      ...bind,
      cert,
      key: readFileSync(join(dir, "key.pem"), "utf8"),
    });
    try {
      const url = "https://127.0.0.1:" + server.port + "/v1/";
      await expect(fetch(url + "device")).rejects.toThrow();
      const tls = { ca: cert };
      const pair = (code: string) =>
        fetch(url + "pair", {
          method: "POST",
          tls,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
      const device = (token: string) =>
        fetch(url + "device", {
          tls,
          headers: { Authorization: "Bearer " + token },
        });
      expect(
        (await fetch(url + "reports", { tls, method: "POST" })).status,
      ).toBe(404);
      expect((await device("bad")).status).toBe(401);
      const code = store.issueCode();
      const response = await pair(code);
      expect(response.status).toBe(201);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const { token } = (await response.json()) as { token: string };
      expect((await pair(code)).status).toBe(401);
      expect((await device(token)).status).toBe(204);
      expect(
        (await fetch(url + "memory", { tls, method: "POST" })).status,
      ).toBe(404);
      const local = new Database(":memory:");
      const sql: SQL = {
        execAsync: async (query) => {
          local.exec(query);
        },
        runAsync: async (query, ...args) => local.query(query).run(...args),
        getAllAsync: async <T>(query: string, ...args: (string | number)[]) =>
          local.query(query).all(...args) as T[],
      };
      await openHistory(sql);
      const now = new Date(2026, 11, 13, 8);
      const sync = morningSync(
        sql,
        () => crypto.randomUUID(),
        async (day) =>
          day === "2026-12-13"
            ? {
                status: "saved",
                recordedAt: now.toISOString(),
                updatedAt: now.toISOString(),
                note: "Fikcyjny poranek",
                scores: { energy: 2, rested: 3, motivation: 4, soreness: 1 },
              }
            : null,
      );
      const vectors = new Set<string>();
      let embeddings = 0;
      const memory = servePrivate(store, {
        ...bind,
        cert,
        key: readFileSync(join(dir, "key.pem"), "utf8"),
        memory: {
          key: "fixture",
          limits: reportLimits({}),
          send: async (_url, init) => {
            embeddings++;
            const body = JSON.parse(String(init.body));
            expect(body.input).toEqual(["Fikcyjny poranek"]);
            return Response.json({
              model: body.model,
              usage: { total_tokens: 6 },
              data: [{ index: 0, embedding: Array(3072).fill(1) }],
            });
          },
          cloud: async (method, path, body) => {
            if (path.endsWith("/points")) return [];
            if (method === "PUT")
              for (const point of (body as { points: { id: string }[] }).points)
                vectors.add(point.id);
            else
              for (const id of (body as { points: string[] }).points)
                vectors.delete(id);
            return { status: "completed" };
          },
        },
      });
      try {
        const remove = (value: string) =>
          fetch("https://127.0.0.1:" + memory.port + "/v1/memory", {
            method: "POST",
            tls,
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + value,
            },
            body: JSON.stringify({
              operation: "delete",
              scope: crypto.randomUUID(),
              items: [{ id: crypto.randomUUID(), revision: 2 }],
            }),
          });
        expect((await remove("bad")).status).toBe(401);
        const deleted = await remove(token);
        expect(deleted.status).toBe(204);
        expect(deleted.headers.get("cache-control")).toBe("no-store");
        expect(embeddings).toBe(0);
        const address = "https://127.0.0.1:" + memory.port;
        const secrets = new Map([[tokenKey(address), token]]);
        const options = {
          address,
          live: true,
          queue: async () => sync,
          uuid: () => crypto.randomUUID(),
          signal: new AbortController().signal,
          vault: {
            read: async (k: string) => secrets.get(k) ?? null,
            save: async (k: string, v: string) => {
              secrets.set(k, v);
            },
            remove: async (k: string) => {
              secrets.delete(k);
            },
          },
          send: (url: string, init: RequestInit) =>
            fetch(url, { ...init, tls }),
        };
        expect(await importNotes(options, "approve", now)).toBe(1);
        expect(vectors.size).toBe(1);
        expect(await importNotes(options, "resume", now)).toBe(0);
        expect(await importNotes(options, "withdraw", now)).toBe(0);
        expect(embeddings).toBe(1);
        expect(vectors.size).toBe(0);
        store.revokeAll();
        expect((await remove(token)).status).toBe(401);
      } finally {
        memory.stop(true);
        local.close();
      }
      expect((await device(token)).status).toBe(401);

      // Exercise the mobile protocol against the real listener with a temporary CA.
      const credentials = new Map<string, string>();
      const client = (action: "pair" | "check", code?: string) =>
        connect(
          new URL(url).origin,
          {
            read: async (key) => credentials.get(key) ?? null,
            save: async (key, value) => {
              credentials.set(key, value);
            },
            remove: async (key) => {
              credentials.delete(key);
            },
          },
          (endpoint, init) => fetch(endpoint, { ...init, tls }),
          action,
          new AbortController().signal,
          code,
        );
      expect(await client("pair", store.issueCode())).toBe("saved");
      expect(await client("check")).toBe("verified");
      store.revokeAll();
      expect(await client("check")).toBe("revoked");
      expect(credentials.size).toBe(0);
    } finally {
      server.stop(true);
    }
    let calls = 0;
    let outbound: RequestInit | undefined;
    const reports = servePrivate(store, {
      ...bind,
      cert,
      key: readFileSync(join(dir, "key.pem"), "utf8"),
      memory: {
        key: "fixture",
        limits: reportLimits({}),
        cloud: async (_, path, body: any) => {
          const hit = (id: string) => ({ id, payload: { revision: 1 } });
          return path.endsWith("/query")
            ? {
                points: [
                  { ...hit(body.filter.must[0].has_id[0]), score: 0.64 },
                ],
              }
            : [hit(body.ids[0])];
        },
        send: async (_, init) =>
          Response.json({
            status: "completed",
            model: JSON.parse(String(init.body)).model,
            usage: { input_tokens: 20, output_tokens: 5 },
            output: [
              {
                type: "message",
                content: [
                  {
                    type: "output_text",
                    text: JSON.stringify({
                      A: {
                        verdict: "match",
                        reason: "Both describe a hard start after work.",
                      },
                    }),
                  },
                ],
              },
            ],
          }),
      },
      provider: {
        key: "fixture",
        limits: reportLimits({}),
        send: async (_url, init) => {
          calls++;
          outbound = init;
          const prompt = JSON.parse(String(init.body)).input;
          if (calls === 1) {
            expect(prompt).toContain("Local ride");
            expect(prompt).not.toContain("Duplicate");
          } else expect(prompt).not.toContain("Local ride");
          return Response.json({
            status: "completed",
            model: JSON.parse(String(init.body)).model,
            usage: { input_tokens: 100, output_tokens: 55 },
            output: [
              {
                type: "message",
                content: [
                  {
                    type: "output_text",
                    text: JSON.stringify(
                      calls === 1
                        ? {
                            search: {
                              sport: "none",
                              previous: "none",
                              metric: "energy",
                              question: "experience",
                              terms: [],
                            },
                            familiarSource: "memory",
                            familiar: [
                              "On one earlier morning you described difficulty getting started after work.",
                              "You rode 900 km.",
                            ],
                            context: ["You logged 6 h 5 min of sleep."],
                            training: [{ id: "difficulty" }],
                            recovery: [
                              {
                                id: "rise",
                                text: "Your HRV rose on 3 of 6 paired mornings after single-workout days.",
                              },
                            ],
                          }
                        : {
                            sentences: {
                              s1: { verdict: "supported", reason: "none" },
                              s2: { verdict: "supported", reason: "none" },
                              s3: { verdict: "supported", reason: "none" },
                              s4: { verdict: "supported", reason: "none" },
                              s5: {
                                verdict: "contradicted",
                                reason: "incorrect_number",
                              },
                            },
                          },
                    ),
                  },
                ],
              },
            ],
          });
        },
      },
    });
    try {
      const id = crypto.randomUUID();
      const payload = {
        id,
        mode: "automatic",
        day: localDay(new Date()),
        consent: { reports: true, notes: true, verification: true },
        context: noteTrialContext("twoSessions", true),
      };
      const post = (token: string) =>
        fetch("https://127.0.0.1:" + reports.port + "/v1/reports", {
          tls: { ca: cert },
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });
      expect((await post("bad")).status).toBe(401);
      expect(calls).toBe(0);
      const token = store.pair(store.issueCode())!;
      const origin = "https://127.0.0.1:" + reports.port;
      const items = new Map([[tokenKey(origin), token]]);
      const vault = {
        read: async (key: string) => items.get(key) ?? null,
        save: async (key: string, value: string) => {
          items.set(key, value);
        },
        remove: async (key: string) => {
          items.delete(key);
        },
      };
      await saveConsent(origin, vault, payload.consent);
      const cacheControl: (string | null)[] = [];
      const session = createReportSession(
        origin,
        vault,
        async (url, init) => {
          const response = await fetch(url, { ...init, tls: { ca: cert } });
          cacheControl.push(response.headers.get("cache-control"));
          return response;
        },
        () => id,
      );
      const run = () =>
        session.run({
          date: Date.now(),
          mode: "automatic",
          signal: new AbortController().signal,
          current: () => true,
          loading: () => {},
          local: async (body, draft) => {
            expect(body).toHaveProperty("search");
            expect(body).toMatchObject({
              trace: {
                training: "verified",
                recovery: "verified",
                familiar: "partial",
              },
            });
            return draft;
          },
          recall: async (note, exchange) => {
            const row = () => ({ id: crypto.randomUUID(), revision: 1 });
            const candidate = row();
            expect(
              await exchange({
                operation: "search",
                scope: crypto.randomUUID(),
                current: row(),
                candidates: [candidate],
              }),
            ).toEqual({ candidates: [{ ...candidate, score: 0.64 }] });
            const previous = "Znów trudno było zacząć po pracy.";
            const verdicts = [
              {
                verdict: "match",
                reason: "Both describe a hard start after work.",
              },
            ] as const;
            expect(
              await exchange({
                operation: "verify",
                current: note,
                candidates: [previous],
              }),
            ).toEqual({ index: 0, verdicts });
            return {
              check: {
                outcome: "verified",
                candidates: [
                  { day: "2025-03-30", score: 0.64, ...verdicts[0] },
                ],
              },
              recalled: {
                localDate: +new Date(2025, 2, 30),
                note: previous,
                scores: { rested: 3, energy: 2, motivation: 1, soreness: 2 },
                sleepMinutes: null,
                hrvMs: null,
                restingBpm: null,
                workouts: [],
                recordedSessions: null,
              },
            };
          },
          build: async () => ({
            identity: "fixture",
            localDates: new Map([
              ["m1", +new Date(2025, 2, 30)],
              ["m2", +new Date(2025, 2, 28)],
            ]),
            context: {
              ...payload.context,
              followUps: [
                {
                  horizon: 7 as const,
                  group: "All matched days" as const,
                  possible: 6,
                  observations: [
                    {
                      metric: "rested" as const,
                      higher: 4,
                      lower: 1,
                      unchanged: 0,
                      estimated: false,
                    },
                  ],
                },
              ],
              localMemories: ["Duplicate", "Local ride"].map((note, i) => ({
                source: "m" + (i + 1),
                sleepMinutes: 400,
                hrvMs: 50,
                energyChange: null,
                hrvChangeMs: null,
                workout: { activity: "Cycling", note },
              })),
            },
          }),
        });
      const first = await run();
      expect(first?.status).toBe("ready");
      expect(first?.text).toContain(
        "Training\nAcross 7 similar mornings, 5 of 8 rated workouts with a high average HR zone",
      );
      expect(first?.text).toContain("Recovery\nYour HRV rose");
      expect(first?.text).toContain(
        "Something familiar\nSun, 30 Mar 2025 · One experience\nOn one earlier morning",
      );
      expect(first?.text).not.toContain("7 days later");
      expect(first?.text).not.toContain("900 km");
      expect(cacheControl).toEqual(Array(4).fill("no-store"));
      expect(String(outbound?.body)).toContain("Znów trudno");
      expect(await run()).toEqual(first);
      expect((await post(token)).status).toBe(409);
      store.revokeAll();
      expect((await post(token)).status).toBe(401);
      expect(calls).toBe(2);
      expect(first?.text).not.toContain("900");
      expect(JSON.parse(String(outbound?.body))).toMatchObject({
        model: "gpt-5.4-mini-2026-03-17",
        store: false,
        reasoning: { effort: "low" },
      });
      expect(String(outbound?.body)).not.toContain(token);
      expect(String(outbound?.body)).not.toContain(id);
    } finally {
      reports.stop(true);
    }
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Railway accepts pairing only through its configured HTTPS edge", async () => {
  const store = openStore(":memory:");
  const railwayDomain = "fictional.up.railway.app";
  const bind = { hostname: "127.0.0.1", port: 0 };
  expect(() => servePrivate(store, { ...bind, railwayDomain: "" })).toThrow();
  const server = servePrivate(store, { ...bind, railwayDomain });
  const headers = {
    host: railwayDomain,
    "x-forwarded-proto": "https",
    "x-railway-request-id": "fictional",
  };
  const get = (path: string, extra = {}) =>
    fetch(new URL(path, server.url), { headers: { ...headers, ...extra } });
  try {
    expect((await fetch(new URL("/healthz", server.url))).status).toBe(200);
    for (const invalid of [
      { host: "other.up.railway.app" },
      { "x-forwarded-proto": "http" },
      { "x-railway-request-id": "" },
    ])
      expect((await get("/v1/device", invalid)).status).toBe(400);
    expect((await get("/v1/device")).status).toBe(401);
    const code = store.issueCode();
    const pair = () =>
      fetch(new URL("/v1/pair", server.url), {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
    const paired = await pair();
    expect(paired.status).toBe(201);
    const { token } = (await paired.json()) as { token: string };
    expect((await pair()).status).toBe(401);
    const auth = { authorization: "Bearer " + token };
    expect((await get("/v1/device", auth)).status).toBe(204);
    for (const path of ["/v1/reports", "/v1/memory", "/v1/recall"])
      expect((await get(path, auth)).status).toBe(404);
    store.revokeAll();
    expect((await get("/v1/device", auth)).status).toBe(401);
  } finally {
    server.stop(true);
    store.close();
  }
});
