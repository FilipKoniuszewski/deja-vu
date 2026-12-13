import { handle } from "./api";

const server = Bun.serve({
  hostname: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3017),
  fetch: handle,
});
console.log(server.url.href);
