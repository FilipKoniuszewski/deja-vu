import { test, expect } from "bun:test";
import { connect, privateOrigin } from "../client";

const host = "https://training-mac.local:3443";
const code = "a".repeat(20);
const token = "b".repeat(64);
function setup() {
  const values = new Map();
  const requests = [];
  const vault = {
    read: async (key) => values.get(key) ?? null,
    save: async (key, value) => values.set(key, value),
    remove: async (key) => values.delete(key),
  };
  const controller = new AbortController();
  const run = (
    action,
    status,
    body = { token },
    address = host,
    input = code,
  ) =>
    connect(
      address,
      vault,
      async (url, init) => {
        requests.push({ url, ...init });
        return { status, json: async () => body };
      },
      action,
      controller.signal,
      input,
    );
  return { values, requests, run, controller, vault };
}

test("only a bare HTTPS origin and a valid code can start pairing", async () => {
  const { run, requests } = setup();
  for (const address of [
    "http://demo.local",
    host + "/path",
    host + "?x",
    host + "#fragment",
    "https://user@host",
    "https://host:99999",
  ]) {
    expect(privateOrigin(address)).toBeNull();
    expect(await run("pair", 201, {}, address)).toBe("offline");
  }
  expect(await run("pair", 201, {}, host, "short")).toBe("invalid");
  expect(requests).toHaveLength(0);
});

test("pairing sends only the code, scopes credentials and handles temporary failure and revocation", async () => {
  const { run, requests, values } = setup();
  expect(await run("load")).toBe("empty");
  expect(await run("pair", 201)).toBe("saved");
  expect(await run("load")).toBe("saved");
  expect(await run("check", 204, {}, host + "0")).toBe("empty");
  expect(await run("check", 204, {}, "https://other.local")).toBe("empty");
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    url: host + "/v1/pair",
    method: "POST",
    body: JSON.stringify({ code }),
    redirect: "error",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
  });
  expect(await run("check", 503)).toBe("offline");
  expect(await run("check", 204)).toBe("verified");
  expect(requests[2]).toMatchObject({
    url: host + "/v1/device",
    method: "GET",
    redirect: "error",
    credentials: "omit",
    headers: { Authorization: "Bearer " + token },
  });
  expect(requests[2].body).toBeUndefined();
  expect(await run("check", 401)).toBe("revoked");
  expect(values.size).toBe(0);
});

test("failed exchanges and cancelled requests never save credentials", async () => {
  const { run, controller, values, requests, vault } = setup();
  expect(await run("pair", 401)).toBe("rejected");
  expect(await run("pair", 201, { token: "invalid" })).toBe("offline");
  expect(await run("pair", 307)).toBe("offline");
  vault.save = async () => {
    throw Error();
  };
  expect(await run("pair", 201)).toBe("unsaved");
  controller.abort();
  expect(await run("pair", 201)).toBe("offline");
  expect(requests).toHaveLength(4);
  expect(values.size).toBe(0);
});

test("forget works locally without contacting the server", async () => {
  const { run, requests, values } = setup();
  await run("pair", 201);
  expect(await run("forget")).toBe("empty");
  expect(requests).toHaveLength(1);
  expect(values.size).toBe(0);
});

test("Dev uses the local watch server and only release builds select Railway", async () => {
  const { backendAddress } = await import("../origin");
  const railway = "https://fictional.up.railway.app";
  expect(backendAddress(false, host, railway)).toBe(railway);
  expect(backendAddress(false, host)).toBe(host);
  expect(backendAddress(true, host)).toBe("https://training-mac.local:3444");
  expect(backendAddress(true, host, railway)).toBe(
    "https://training-mac.local:3444",
  );
  expect(backendAddress(true, railway)).toBeUndefined();
  for (const invalid of [
    "http://fictional.up.railway.app",
    railway + ".example",
    railway + "/pair",
  ])
    expect(backendAddress(false, host, invalid)).toBeUndefined();
  const { run } = setup();
  expect(await run("pair", 201)).toBe("saved");
  expect(await run("load", 200, {}, railway)).toBe("empty");
  expect(await run("pair", 201, { token }, railway)).toBe("saved");
  await run("forget", 200, {}, railway);
  expect(await run("load")).toBe("saved");
});
