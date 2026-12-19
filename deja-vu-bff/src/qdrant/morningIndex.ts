// A model change requires a separate collection and a rebuild from approved notes.
export const morningIndex = {
  collection: "deja_vu_morning_notes_v1",
  model: "text-embedding-3-large",
  size: 3072,
  distance: "Cosine",
} as const;
