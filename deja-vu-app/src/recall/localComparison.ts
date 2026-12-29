export type ComparisonStatus = "completed" | "deadline" | "failed";

// The same per-morning budget applies in a live report and in local replay.
export async function localComparison<T>(
  parent: AbortSignal,
  run: (signal: AbortSignal) => Promise<T>,
  limitMs = 3000,
) {
  return withinDeadline(parent, run, limitMs).catch(() => ({
    status: "failed" as const,
  }));
}

// Conflicting workout metadata must still stop report generation, even
// though an optional read that runs out of time can safely fall back.
export async function withinDeadline<T>(
  parent: AbortSignal,
  run: (signal: AbortSignal) => Promise<T>,
  limitMs: number,
) {
  if (parent.aborted) return { status: "cancelled" } as const;
  const expires = performance.now() + limitMs;
  const child = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel!: () => void;
  const stop = new Promise<{ status: "deadline" | "cancelled" }>((resolve) => {
    cancel = () => resolve({ status: "cancelled" });
    timer = setTimeout(() => resolve({ status: "deadline" }), limitMs);
  });
  parent.addEventListener("abort", cancel);
  try {
    const start = async () => run(child.signal);
    const task = start().then((value) => ({
      status: "completed" as const,
      value,
    }));
    const result = await Promise.race([task, stop]);
    if (parent.aborted) return { status: "cancelled" } as const;
    // A long synchronous pass can delay the timer past the deadline.
    if (performance.now() >= expires) return { status: "deadline" } as const;
    return result;
  } finally {
    clearTimeout(timer);
    parent.removeEventListener("abort", cancel);
    child.abort();
  }
}
