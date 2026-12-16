# 11. Prepare today's report on demand in Daily

## Status

Accepted for iPhone evaluation.

## Decision

After a manual read of the current week returns data, save a local startup flag in SecureStore. On later launches, load the current week automatically. On returning to Daily from the background after midnight, advance only if the selected date was today when the data loaded. Use actual load time because the HealthKit cutoff can represent a historical date.

Start the first search after rendering today's eligible, selected page. Count recorded workouts and summarize next-morning HRV using the existing collapsed report. Add feeling rested from at least three eligible pairs. Keep individual workout series, ranking refinement, full comparisons and personal notes in the detailed experience. Previous dates search on request.

Cache completed rankings and workout metadata in memory by day object. Switching tabs reuses the health snapshot. Refreshing replaces it. Successful check-in writes and zone edits invalidate the ranking. A new morning entry can advance the shared comparison cutoff to its edit time, capped at local noon. Never use later outcomes to rerank. Cancel pending batches on leaving the active page and discard stale completions.

## Consequences

The first daily summary can precede refinement. Apply completed changes after exploration closes if its dates were locked. Keep the existing summary visible during check-in updates. Test actual cold launch and check-in latency on device. No reports or personal records are sent to the server.
