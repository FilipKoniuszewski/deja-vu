import type { DailyPreview } from "./dailyReport";
import type { ReportView } from "./reportSession";

type Key = { date: number | null; access: string; checkIn: number };
/** The last thing Daily could show, kept while a new snapshot is prepared. */
export type Held = {
  date: number;
  access: string;
  /** Check-in revision this view was decided for. */
  checkIn: number;
  view?: ReportView;
  /** Today's first report has not been written, so a new check-in can start it. */
  first: boolean;
};

const same = (held: Held | undefined, key: Key): held is Held =>
  !!held && held.date === key.date && held.access === key.access;

/** A visible report survives an edit. Without one, a new check-in starts the wait at once. */
export function heldView(held: Held | undefined, key: Key) {
  if (!same(held, key)) return;
  if (held.view?.text || held.checkIn === key.checkIn) return held.view;
  return held.first ? ({ status: "loading" } as const) : undefined;
}

/** Result of the local look. It never replaces a report or an answer for this check-in. */
export function holdLook(
  held: Held | undefined,
  key: Key & { date: number },
  view: ReportView | undefined,
): Held {
  if (same(held, key) && (held.view?.text || held.checkIn === key.checkIn))
    return held;
  return { ...key, view, first: view?.status === "loading" };
}

/** Result of the full check. Nothing to write yet, as before a check-in, keeps the first report expected. */
export function holdAnswer(
  held: Held | undefined,
  key: Key & { date: number },
  view: ReportView | undefined,
): Held {
  return {
    ...key,
    view: view?.text ? view : undefined,
    first: !view && same(held, key) && held.first,
  };
}

/** An update keeps the report on screen until the new one is verified. */
export function shownView(
  answer: ReportView | undefined,
  earlier: ReportView | undefined,
): ReportView | undefined {
  return answer?.status === "loading" && earlier?.text
    ? { ...earlier, status: "loading" }
    : (answer ?? earlier);
}

export type DailyReport = ReportView & {
  regenerate?: () => void;
  /** Writing takes longer than usual, so the local summary is shown meanwhile. */
  slow?: boolean;
};

/** Similar mornings named in the headline, or null when there is no close match. */
export function matchCount(headline: string | undefined) {
  const match = headline && /^(\d+) (similar mornings?)$/.exec(headline);
  return match ? { count: match[1], noun: match[2] } : null;
}

/** Nothing is written without a close match, so that wait is not announced. */
export function announced<T extends ReportView>(
  ai: T | undefined,
  preview: DailyPreview | undefined,
) {
  const idle =
    ai?.status === "loading" &&
    !ai.text &&
    !!preview &&
    !matchCount(preview.headline);
  return idle ? undefined : ai;
}

/** The first report of the day is being written and there is nothing earlier to show. */
export function awaitingReport(
  ai: DailyReport | undefined,
  preview: DailyPreview | undefined,
  failed: boolean,
) {
  return (
    ai?.status === "loading" &&
    !ai.text &&
    !ai.slow &&
    !failed &&
    (!preview || !!matchCount(preview.headline))
  );
}

// Automatic and manual requests have separate server quotas. In Dev, keep
// manual testing available even after another client used the automatic slot.
export function showReportAction(status: ReportView["status"], dev: boolean) {
  return dev || (status !== "ready" && status !== "limit");
}
