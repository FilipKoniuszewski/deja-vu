// A model change requires a separate collection and a rebuild from approved notes.
export const morningIndex = {
  collection: morningCollection(
    process.env.RAILWAY_ENVIRONMENT_NAME,
    !!process.env.RAILWAY_ENVIRONMENT_ID || process.argv[2] === "railway",
  ),
  model: "text-embedding-3-large",
  size: 3072,
  distance: "Cosine",
} as const;

export function morningCollection(
  environment: string | undefined,
  railway: boolean,
) {
  if (environment === "development") return "deja_vu_morning_notes_dev_v1";
  if (environment === "production" || (!railway && environment === undefined))
    return "deja_vu_morning_notes_v1";
  throw Error("Unknown environment for morning notes");
}
