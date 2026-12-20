import { useEffect, useState } from "react";

// Safety limits, not typical times. After a check-in the phone searches and
// ranks again for several seconds, then writing takes about ten more. Leaving
// the wait earlier would swap the card twice on an ordinary morning.
const comparingLimit = 45000;
// The Mac may be unreachable, and a request only gives up after a minute.
const writingLimit = 30000;

/** True once a wait has run past its limit. Every check-in starts a new wait. */
export function useWaitLimit(
  waiting: boolean,
  comparing: boolean,
  checkIn: number,
) {
  const [slow, setSlow] = useState(false);
  useEffect(() => setSlow(false), [waiting, checkIn]);
  useEffect(() => {
    if (!waiting || slow) return;
    const timer = setTimeout(
      () => setSlow(true),
      comparing ? comparingLimit : writingLimit,
    );
    return () => clearTimeout(timer);
  }, [waiting, comparing, checkIn, slow]);
  return waiting && slow;
}
