# Daily UI audit

Keep the morning report easy to reach. Use the same visual hierarchy across dates and keep technical details available on demand.

## Implemented in order

1. **Morning check-in** — Show a compact saved entry on Daily. Keep Trends free of today's prompt.
2. **Refresh** — Keep the first read prominent. Pair later refreshes with the actual read time and flag partial updates.
3. **Navigation** — Use small, optically centered chevrons where they clarify an interaction. Avoid duplicating explicit actions.
4. **Loading** — Align skeletons with the content they replace. Keep existing data visible during refresh.
5. **Overview** — Compare sleep in minutes, HRV in percent and resting HR in bpm. Reveal prior 28-day averages beside the date.
6. **Training load** — Show the previous seven days, incomplete session counts and estimates. Compare complete windows with the previous four weeks.
7. **Check-in motion** — Clip the expanding ratings and note. Keep the report together during rapid taps. Respect Reduce Motion.
8. **Consistency across dates** — Share the collapsed check-in, rating layout and note styling. Use the same neutral chevron across dates. Only today has Edit. Use the same navigation row for Find and Explore. Preserve the Workouts heading when sessions are missing.

9. **Load colors** — Use the same light-to-saturated blue scale for Low, Typical and High in Daily and the detailed chart. Keep missing workout records gray. Labels and counts remain readable independently of color.

## Device checks before v5.1

- Switch between today and previous days with saved, skipped and missing entries. Confirm the calendar stays put and long notes stay hidden until requested.
- Check manual search on older dates and automatic reporting today. Confirm the reference date survives returning from the sheet.
- Check zero, unavailable, single and multiple workouts. Missing records cannot establish rest.
- Repeat with larger text, VoiceOver and Reduce Motion.

Evidence & Data Quality has started with feeling-rested observations. Keep the larger report redesign for evaluation after the first AI report experiment.
