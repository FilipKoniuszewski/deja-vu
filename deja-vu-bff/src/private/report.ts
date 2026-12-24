import { requestSchema } from "./context";
import { generate, type Provider } from "./generate";
import type { PrivateStore } from "./store";
import { evidence } from "./writer";

const fallback = (status: number) =>
  Response.json(
    { fallback: true },
    { status, headers: { "Cache-Control": "no-store" } },
  );

export async function report(
  request: Request,
  store: PrivateStore,
  provider: Provider,
  token: string,
) {
  if (request.method !== "POST") return fallback(405);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fallback(415);
  const body = await request.json().catch(() => null);
  if (!body) return fallback(400);
  try {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) return fallback(422);
    const { id, mode, day, context } = parsed.data;
    const sources = evidence(context);
    if (
      !Array.from(sources.values()).some((s) => s.section === "context") ||
      sources.size > 100
    )
      return fallback(422);
    const result = await generate(
      store,
      provider,
      { id, mode, day },
      sources,
      token,
      request.signal,
      request.headers.get("X-Report-Format") === "focus-v2",
      request.headers.get("X-Local-Search") === "1" &&
        context.reference.note !== undefined,
      request.headers.get("X-Report-Sections") === "1",
    );
    if (result.error) {
      switch (result.error) {
        case "date":
          return fallback(422);
        case "daily":
        case "budget":
          return fallback(429);
        case "duplicate":
          return fallback(409);
        case "access":
          return fallback(401);
        case "rejected":
          return fallback(502);
        default:
          return fallback(503);
      }
    }
    return Response.json(
      {
        id,
        similarMornings: context.similarMornings,
        writer: result.writer,
        ...result.kept,
        ...(result.trace && {trace: result.trace}),
        ...(result.search && { search: result.search }),
        ...(result.limited && { limited: true }),
        // A single eligible day needs no model selection. Resolve its date only on the phone.
        ...(result.kept.familiar.length > 0 && {
          familiarSource:
            result.source ??
            (context.recalled ? "memory" : context.experiences[0]?.source),
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return fallback(503);
  }
}
