import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { servePrivate } from "../server";
import { openStore } from "../store";
import { connect } from "../../../../deja-vu-app/src/pairing/client";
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
      expect((await device("bad")).status).toBe(401);
      const code = store.issueCode();
      const response = await pair(code);
      expect(response.status).toBe(201);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const { token } = (await response.json()) as { token: string };
      expect((await pair(code)).status).toBe(401);
      expect((await device(token)).status).toBe(204);
      store.revokeAll();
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
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
