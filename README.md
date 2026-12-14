# Déjà Vu

Select a date under **Overview** and tap **Find similar mornings**. The app reads sleep and HRV for the preceding 365 calendar days on demand. It ranks earlier mornings on the phone and shows differences from the selected date. The provisional limits are ±5 ms of HRV and ±30 minutes of sleep. Workouts for each matched date load as you scroll. They do not affect the ranking. A missing workout does not establish a rest day. Tap **Refresh data** to clear cached results.

Use English for all interface copy, code comments, documentation, diagrams and architecture decision records.

## What happened next?

In **Similar mornings**, expand **What happened next?** and choose **+1 day**, **+3 days** or **+7 days**. The report compares each matched day with the exact local date that many days later. The reference date and all later dates are excluded. Open a different horizon to see how coverage changes.

Each metric shows the mean of the paired differences and the number of usable pairs out of all matches. Check individual before and after values below each workout list. A missing measurement leaves a gap for that metric. The summary includes all matched days regardless of training and cannot establish a workout's effect.

## Morning check-in

Rebuild the iOS development client after installing Expo SecureStore. Tap **Check in** without connecting Apple Health or the demo server. Rate energy, muscle soreness, motivation and feeling rested from 1 to 5. Higher soreness means more discomfort. Add up to 240 characters or leave the note empty.

Choose **Skip for today** to dismiss the prompt. **Check in now** reopens it. **Edit** lets you update or delete today's saved entry. Close and reopen the app to verify persistence. After loading the seven-day panel, select an earlier date to review a prior check-in. Only today's entry can be changed.

[Local storage decision](doc/adr/0003-morning-check-in-storage.md)

## Read Apple Health data on an iPhone

Use a development build with Xcode, CocoaPods and a signing team that supports HealthKit. Expo Go can only show the demo. From the project root, run the following and select your paired iPhone.

```sh
cd deja-vu-app
bun install
bun run run:ios
```

Rebuild the development client after changes to the iOS permission description. Tap **Read health data** to request read-only access to Sleep, Heart Rate Variability, Resting Heart Rate, Heart Rate, Workouts and, where available, Cycling Power. Each permission is optional. The panel works without the demo server and keeps results in memory on the device.

Tap a date to open its details. Swipe right on the daily metrics to move back one day or left to move forward. The latest day is on the right. Compare sleep with AutoSleep. For HRV, compare the sample count and mean against individual Apple Health SDNN entries from midnight up to 6 am from the displayed source. For resting heart rate, check the last entry for that date. Tap **Refresh data** after new samples arrive. Missing permissions can look like missing data. See the [selection rules](doc/product/mvp-diagram.md).

In **Overview → Daily**, use the arrows to move by a week or tap the date range to open the calendar. A dot marks days with recorded workouts. Choose **Today** to return to the latest week.

**Trends** ends at the rightmost day of the displayed week. Tap or drag across either chart to inspect both metrics. Switch to **Daily** to open that date. Selecting a weekly point opens the last displayed day of that week. Each chart has its own scale. Gaps indicate missing readings.

- **7D** and **30D** show daily HRV and resting heart rate.
- **90D** adds a trailing mean where all seven daily readings are available.
- **1Y** groups 365 days by Monday–Sunday weeks. The first and last weeks may be shorter. Each metric shows how many days contributed to its mean.

Within each day, compare the workout list with Apple Health. Check a day with multiple sessions, a day without any and a cycling workout with power data. Confirm sport, local start time, duration, distance and source. Refresh twice to check that sessions do not accumulate. A missing workout does not confirm a rest day.

## Personal baseline

In **Daily**, compare sleep duration, HRV and resting HR with the mean of the preceding 28 local dates. Each metric needs at least 14 valid days. Missing dates do not extend the window. The signed percentage is relative to the unrounded mean. Before 6 am, partial HRV has no percentage. Today's sleep and resting HR can still change.

In **Trends**, the mint line shows the corresponding rolling mean. In **1Y**, each weekly point uses the 28 dates before the first displayed date of that week. In **90D**, the bold series remains a separate seven-day mean. The baseline does not change the morning ranking.

## Workout heart rate

Rebuild the iOS client and allow **Heart Rate** when reading Apple Health. In **Daily** or **Similar mornings**, open **Zones** on a workout. Check the average and maximum against the source workout. If the summary is missing, the sheet can calculate the missing values from linked samples.

Choose **Set cycling zones** or **Set running zones** and enter the first bpm for Z2 through Z5. Save, reopen the sheet, and check another sport to verify the settings are independent. **Edit** updates the boundaries for all sessions of that type, including older ones. No thresholds are assumed.

Each bar shows the percentage of covered time in one zone, from Z5 down to Z1. Durations use m:ss or h:mm:ss. Recorded pauses, intervals over 30 seconds and time outside the first and last linked readings are excluded. A summary can exist without enough samples for a breakdown. [Calculation and storage decision](doc/adr/0004-workout-heart-rate.md)

### HR intensity and training load

Open **Zones** to see a provisional estimate for a single workout. The app weights each zone number by covered time and rounds the mean to the nearest zone, with ties going up. Z1 through Z5 map to Recovery, Easy, Moderate, Hard and Very hard. The label describes heart rate intensity only. Check the separate time in Z4–Z5 for intervals that the mean can hide.

The estimate requires at least 80% coverage and consistent duration. The cutoff is a product assumption. Current sport settings apply even to older sessions. Power, daily load, subjective feedback and morning matching remain independent.

**Training load** awards one point per covered minute for each zone level. For example, 30 minutes entirely in Z2 earn 60 points and three hours earn 360. Both sessions have the same HR intensity. Only observed intervals count, so missing coverage may reduce the score. Totals use full precision before display rounding. This provisional score describes one workout and does not estimate recovery or account for power.

### Recent training load

In **Daily**, **7D Training Load** sums estimated points from the seven local calendar days before the selected date. The selected day is excluded. Compare a morning after a double session with the individual workout scores. The total is rounded once.

**vs usual** compares this week with the mean of the four preceding, non-overlapping weeks. Each of the five weeks needs a recorded workout and a score for every recorded session. A missing profile, insufficient heart rate coverage or an unfinished session at midnight prevents a full comparison. A fraction such as **3/4 workouts** marks a subtotal. No recorded workouts means unknown load.

Current zone settings apply to all dates. Saving zones recalculates the row. This is a descriptive estimate and does not change similar morning rankings.

## Post-workout check-in

Open a workout under **Overview** and tap **Post-workout check-in**. Rate satisfaction (**Disappointed**, **Neutral**, **Satisfied**) and difficulty relative to your expectations (**Easier than expected**, **As expected**, **Harder than expected**). Both answers are required to save. Add an optional note or skip the check-in. A skipped session can be rated later via **Check in now**.

Older responses retain their original meaning. Use **Add ratings** to answer the two questions without discarding the earlier response. Deleting the check-in also removes that earlier response.

For a two-session day, rate one session and skip the other. Refresh Apple Health, change dates and return. Confirm both states are preserved. Editing or deleting feedback leaves the workout and morning record intact. Use the calendar to reopen a past session for editing. Feedback stays in SecureStore under each HealthKit workout UUID.

## Run the demo on the iOS simulator

The fictional report is hidden by default. To enable it, set `EXPO_PUBLIC_SHOW_DEMO=true` in `deja-vu-app/.env` and restart Expo.

Install Bun 1.4.5, Node.js and Xcode with an iOS simulator. Open two terminals in the project root.

Start the backend for frontend (BFF) in the first terminal.

```sh
cd deja-vu-bff && bun install && bun run dev
```

Start Expo in the second terminal.

```sh
cd deja-vu-app && bun install && bun run start --ios
```

The app connects to http://127.0.0.1:3017 by default. To use an iPhone on a trusted Wi-Fi network, start the BFF with `HOST=0.0.0.0 bun run dev`. Set `EXPO_PUBLIC_BFF_BASE_URL=http://YOUR_MAC_LAN_IP:3017` in `deja-vu-app/.env`, replacing the placeholder with your Mac’s local IP address. Restart Expo. Anyone on the network can read the fictional demo data.

The demo requires no credentials. Keep service keys in `deja-vu-bff/.env` only. Create a dedicated Déjà Vu collection before writing to Qdrant.

## Verify changes

Keep tests in a `__tests__` directory inside the feature they cover. For example, `src/health/__tests__/metrics.test.js` covers `src/health/metrics.ts`. Modules directly under `src` use `src/__tests__`. Keep the `.test.js` or `.test.ts` suffix so Bun discovers the files.

Run `bun run typecheck` and `bun test` in each package. Use `TZ=Europe/Warsaw bun test` in the app to exercise both daylight saving transitions.

[Product vision](doc/product/target-diagram.md) · [MVP data flow](doc/product/mvp-diagram.md) · [Roadmap](doc/plan/roadmap.md) · [Architecture decisions](doc/adr)
