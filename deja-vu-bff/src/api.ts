import { demo } from "./mornings";

export function handle(request: Request) {
  if (new URL(request.url).pathname !== "/v1/demo/mornings")
    return new Response("Not found", { status: 404 });
  if (request.method !== "GET")
    return new Response(null, { status: 405, headers: { Allow: "GET" } });
  return Response.json(demo);
}
