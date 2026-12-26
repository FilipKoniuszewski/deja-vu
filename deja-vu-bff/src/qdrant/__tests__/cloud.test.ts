import { expect, test } from "bun:test";
import { checkCloud, cloudClient } from "../cloud";

const host = "https://example.cloud.qdrant.io";
const ok = (result: unknown) => Response.json({ status: "ok", result });

test("require a Cloud HTTPS endpoint and a key before dispatch", () => {
  for (const url of [
    undefined,
    "http://example.cloud.qdrant.io",
    host + ".example.org",
    host + "/dashboard",
  ]) {
    expect(() => cloudClient(url, "test")).toThrow();
  }
  expect(() => cloudClient(host, "")).toThrow();
});

test("reject redirects and hide error bodies without deleting on create failure", async () => {
  const methods: string[] = [];
  const client = cloudClient(host, "test", async (url, init) => {
    methods.push(init.method!);
    expect(url).toStartWith(host + ":6333/collections/deja_vu_probe_");
    expect(init.redirect).toBe("error");
    expect(new Headers(init.headers).get("api-key")).toBe("test");
    return new Response("sensitive", { status: 403 });
  });
  await expect(checkCloud(client)).rejects.toThrow(/^Qdrant HTTP 403$/);
  expect(methods).toEqual(["PUT"]);
});

test("remove only the new probe even when the nearest match is wrong", async () => {
  const urls: string[] = [];
  const client = cloudClient(host + ":6333/", "test", async (url, init) => {
    urls.push(url);
    if (init.method === "POST") return ok({ points: [{ id: "wrong" }] });
    return ok(true);
  });
  await expect(checkCloud(client)).rejects.toThrow("Unexpected Qdrant match");
  expect(urls).toEqual([
    urls[0],
    urls[0] + "/points?wait=true",
    urls[0] + "/points/query",
    urls[0],
  ]);
});

test("hide transport errors and clean up after a failed write", async () => {
  const methods: string[] = [];
  const client = cloudClient(host, "test", async (_, init) => {
    methods.push(init.method!);
    if (methods.length === 2) throw new Error("sensitive");
    return ok(true);
  });
  await expect(checkCloud(client)).rejects.toThrow(
    /^Qdrant connection failed$/,
  );
  expect(methods).toEqual(["PUT", "PUT", "DELETE"]);
});
