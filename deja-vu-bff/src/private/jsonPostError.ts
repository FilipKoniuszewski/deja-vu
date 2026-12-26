export function jsonPostError(request: Request) {
  if (request.method !== "POST") return 405;
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return 415;
}
