import { expect, test } from "bun:test";
import { handle } from "../api";
test("demo endpoint is read only", async () => {
  const url = "http://localhost/v1/demo/mornings";
  const response = handle(new Request(url));
  expect(response.status).toBe(200);
  expect((await response.json()).matches).toHaveLength(5);
  expect(handle(new Request(url, { method: "POST" })).status).toBe(405);
  expect(handle(new Request(url + "/other")).status).toBe(404);
});
