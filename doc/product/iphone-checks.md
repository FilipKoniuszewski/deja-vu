# iPhone checks

Use an [iPhone development build](../guide.md#read-apple-health-data-on-an-iphone). Select the checks relevant to the change. Keep screenshots and health records out of Git.

## Daily and navigation

- Check the logo and gear clear the iOS clock and battery. Measure the center of the whole Daily / Trends control against the screen center before and after scrolling. The logo fades while the controls stay pinned. Switch tabs while scrolled and check that the first card clears the header.
- Open Settings and then Data sources. Scroll vertically from the left edge, cancel a short right drag and complete a back swipe. Only the completed swipe should leave the page. Return one level at a time. Repeat with Reduce Motion. Tap the status bar to scroll the active screen to the top.
- For a release check the Settings footer. **Deja Vu · Built-in** identifies the embedded bundle. **Deja Vu · OTA** includes a short update ID. Confirm the full runtime against the release record before identifying a commit.

- Read a week with data, then relaunch. Time the first report and the update after saving or editing a morning check-in. Switch to Trends and back. Verify reuse, the selected date and scroll position. Check foregrounding after midnight.
- Swipe between today and earlier days with saved, skipped and missing entries. Today shows only the check-in prompt until a save or skip, then the report with **Edit** or **Check in now** below it. Earlier days read Morning → Training → Next morning and use **Find mornings like this one** on demand. Collapse and expand today's report.
- Tap a face on an unrated workout and confirm the form opens with that satisfaction chosen. Check the zone bar on scored workouts and its absence without zones. Open the calendar from the day title and use the week arrows.
- Check skeleton alignment, including HRV by load. Refresh while data is visible. Verify partial updates and retry after an unavailable read. Repeat with larger text, VoiceOver and Reduce Motion.

## Morning Report

- Compare no matches, missing workout metadata, zero workouts, one session and two sessions on one day. Check session and day counts separately. Missing metadata must leave eligible HRV visible.
- Compare Training with details for the same matches. Edit a historical rating and return to today. Check missing ratings and zero satisfied sessions among harder sessions. Expand only clipped narrative text.
- Compare next-morning ratings and HRV within the same group, each with its own pair count. Check sparse groups, estimated loads and delayed metadata. Verify the transition from workout counts to load when coverage qualifies.
- Expand the HRV average with complete prior averages. Check both deviations and the mean change in ms, including ties and increases. With incomplete coverage check the fallback to ms.
- Compare HRV by load with the one-day By load view for the same matches. Check a shared unit across rows, starting and next means, estimates and both full dates. Check weekday labels and the shared blue scale.

- Time automatic refinement against the six-second fallback on a full HealthKit history. Confirm the new report uses the settled dates. A previously saved version may retain older matches.
- Reopen a saved report and check both dates of a 3- or 7-day pair. Verify repeated workouts on one day, the dated familiar link and a return to today. Test VoiceOver, larger text and the stacked metrics on a narrow device.

## Explore and data quality

- Open the list during refinement. Confirm the dates and expanded card stay fixed, including after saving zones. Refresh after a failed or timed-out refinement to verify retry. Check latency with multiple sessions per day.
- Switch between 1, 3 and 7 days. Keep matches and workout ratings fixed. Verify exact local follow-up dates, paired ratings and missing measurements. Check By count, By intensity and By load with and without charts.
- Open Explore with no next-day HRV. Check the fallback to energy, then Feedback, then dates alone. With large text, check difficulty and satisfaction on multiple workouts and all four available ratings on each morning. Feedback edited on or after the reference date must stay hidden, even if the workout remains visible.
- In a dated Daily memory with multiple rated sessions, verify the difficulty counts. The next morning appears at most once and only after all rated sessions ended.
- Swipe through eligible personal memories and use View day. Verify the reference date after dismissal.
- Select a previous day, open the top-right gear and confirm **Data sources** shows that date. Check larger text, back navigation, Done and swipe dismissal. Confirm Daily keeps the selected day. On a paired phone, check **Settings → Mac connection → AI privacy** without pairing again.
- Compare overnight readings, sleep cutoffs and local dates against **Settings → Data sources** using the [recovery audit](../research/recovery-audit.md#remaining-checks).

## Training comparisons

- Open a workout and inspect earlier sessions. Verify average pace or watts, unknown settings and conflicting settings. Confirm daily resting HR is separate from overnight HRV. A missing pair must leave no invented zero.
- Expand the closest workout matches. Verify each available check-in against that morning’s energy, soreness, motivation and rested scores. Check missing mornings and large text.
- Open Load · 7 days midweek. Check rolling points separately from the Monday–Sunday dates on the link. Check the full count versus the five displayed results. Verify consecutive days, load by sport and Z4–5 as a share of recorded time. For a partial week verify the scored count, no weekly points total and a zone share based only on measured time in scored sessions. Look for clipping with large text.
- Check each following-week change against its own weekday pairs. Try sparse readings, a blank following week and a week spanning a daylight saving transition.
- Open Report coverage. Check that possible duplicate groups leave workout counts unchanged. Replay 30 mornings and check paired difficulty coverage, timeouts and errors separately.
- Compare a report generated with a plan against the logged activity and the actual rating. Verify source dates, recovery horizon and next-day check-in. Inspect the local diagnostics for repeats, incomplete measurements and timeouts.

## Report history

In Recent reports check the newest AI version per day. Count repeated combinations of sport and comparison once across reports with known Training topics. Verify an older version without timing data stays unknown. Compare the Training and Recovery source dates manually, including overlap and missing groups.

Use a development build with SQLCipher. Test deletion on disposable fictional records. Personal generation requires explicit approval.

1. Open Settings → Report history before generating anything. Verify the empty state.
2. After an upgrade, check that previously Useful reports remain visible. Save two versions for a single day. Confirm each has its own feedback controls. Mark one Useful. Check the Useful filter and the other version independently.
3. Relaunch offline. Reopen the day from history and verify exact text and vote. No report request should occur when opening history.
4. Check Not useful and Dismiss on separate versions. Dismiss should hide the question without adding a vote. Check large text and VoiceOver.
5. Cancel a deletion. Confirm a single deletion, then delete all test reports. Relaunch and verify the reports stay gone. Check the original check-ins and workouts.
