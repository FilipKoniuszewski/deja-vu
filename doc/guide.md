# Deja Vu user and developer guide

[Overview](../README.md) · [Roadmap](plan/roadmap.md) · [Architecture decisions](adr/README.md) · [Report feedback plan](plan/report-feedback.md) · [Working agreements](../AGENTS.md)

## Daily and the morning report

The **Daily / Trends** switch stays centered below the iPhone status bar. Scroll down to fade the logo and keep the tabs and Settings gear in reach. In Settings, tap Back or swipe right from the left edge to return one screen at a time.

Use **Read health data** or **Refresh data** once for the current week. After a successful read with data, future launches load the week automatically. Today's **Morning report** appears above workouts in **Daily** when sleep and overnight HRV are available. Supporting counts follow the main observations. **Training** describes how training felt when one intensity group has at least three rated sessions across two or more matched days.

Daily automatically checks historical sleeping heart rate and recent training when available. It gives the extra comparison six seconds before keeping the initial matches. New AI reports use the settled ranking. Earlier reports retain their original evidence. Tap **Training** or **Recovery** to see supporting dates when saved, or **Something familiar** to open one earlier day. Recovery can include changes exactly three or seven days later. The pair counts can differ.

**The next morning** first groups next-morning observations by recorded workout count. In the background it also checks [relative daily load](adr/0008-relative-daily-load.md). The group with more paired check-ins wins, using HRV coverage to break ties or when there are too few check-ins. Load wins equal coverage. Estimated loads are flagged. Each observation needs at least three pairs. If no group qualifies, the summary uses all matched days. When [one combination stands out](adr/0011-daily-report.md#training-and-the-next-morning), Daily can describe HRV and feeling rested in the same sentence. The average shows its own sample size if additional mornings have HRV only.

**HRV vs. your average** shows how far the next morning was above or below the [prior average](adr/0012-hrv-recovery-context.md) for each matched date, averaged across pairs. Tap to see both mornings and mean change in ms. With incomplete baseline coverage, **Average HRV change** stays visible and includes every eligible pair, including unchanged readings. These comparisons cannot isolate the effect of training.

When at least two groups have three or more HRV pairs each, open **Explore similar mornings → What happened next? → Explore comparisons → By load** at one day to compare next-morning HRV with prior 28-day averages. If any displayed pair lacks a baseline, every group shows change in ms instead. Expand a group for average change in ms, mean starting and next-morning HRV, individual readings and changes. Tap a date for both full dates, the earlier HRV average and the previous seven days of recorded load when available. A note identifies estimates by group or date. The info button explains the six-week baseline. A day without a recorded workout may still include activity. Open **Explore similar mornings** for full comparisons and memories.

For an earlier date in **Daily**, tap **Find mornings like this one**. The app searches the preceding 365 calendar days locally. It shows up to 20 mornings scoring at least 75/100. The first results use morning measurements and available ratings. Each date includes its weekday. On an exact score tie, the app selects the morning with more shared measurements, then the more recent date. Explore lists the selected dates newest first. Expand a card for differences and full workout details. **Compared with** shows the earlier value minus the selected morning’s value. Equal readings show zero and missing pairs are omitted. Earlier dates start the same background checks when you open Similar mornings. Apply the refined ranking automatically until the report or morning list opens. After that, keep the current dates fixed and reuse a completed refinement on reopening. Expand a refined match to see its Sleeping HR difference from the reference when both nights have at least three readings. Above the 75-point cutoff, the score gives more credit to matches that also cover the selected morning’s available ratings and prior training. It measures similarity, not the probability of an outcome.

When **Something familiar** on Daily recalls a day with several rated workouts, it counts each difficulty rating. It can show energy and feeling rested once for the next morning if the check-in came after all those sessions ended.

Select a date in **Daily** and tap the gear at the top right. Open **Settings → Data sources** to inspect the sleep intervals, individual HRV timestamps and values, Sleeping HR sample count, and sources for heart readings and workouts.

In **Daily**, tap ⓘ beside the date to see the averages behind **vs usual**. Sleep uses minutes, HRV uses percent and resting heart rate uses bpm. Each comparison requires at least 14 eligible readings in the previous 28 days.

Use **Refresh data** after new health readings. The time beside it shows when the app last read Apple Health, including when browsing earlier weeks. **Partial update** means some data could not be loaded. A morning check-in updates the report automatically. HealthKit comparisons keep the snapshot time. A later check-in can extend the ratings window only. Both cutoffs use local time and stop at noon. Tap a longer observation with a chevron to read the full text. Open **Explore similar mornings** for supporting dates and workouts. Each result uses only earlier training history. Reopening a completed search can reuse its refined results until a refresh or a change to ratings or zones. See [personalized similarity](adr/0005-personalized-morning-similarity.md) for scoring and missing data rules.

For UI changes, follow the [everyday use principles](product/target-diagram.md#everyday-use).

Use English for all interface copy, code comments, documentation, diagrams and architecture decision records.

## What happened next?

**How you felt** compares saved morning check-ins on each matched date and the selected follow-up date. It stays hidden with zero pairs. Expand it for energy, muscle soreness, motivation and feeling rested. A summary appears with three complete pairs. **By load** shows how rested you felt for each group with at least three pairs. These comparisons work independently of heart readings.

In **Similar mornings**, tap **View 20 mornings** below the report to browse individual dates. The count varies with the results. Each date can include multiple workouts. The list starts collapsed on each search. The short report counts workouts on matched dates and summarizes next-morning HRV across all matched dates with paired readings. It requires at least three pairs to describe direction and shows all counts if no direction has a majority. When expanded, the report keeps workout counts and replaces the next-morning sentence with the selected comparison.

In **Similar mornings**, expand **What happened next?** for the next-day comparison. Choose **Next day**, **+3 days** or **+7 days** directly. Workout counts and feedback always refer to the matched dates. The report compares each matched day with the exact local date that many days later. The reference date and all later dates are excluded. Open a different horizon to see how coverage changes.

Each metric shows the mean of the paired differences and the number of usable pairs out of all matches. Check individual before and after values below each workout list. A missing measurement leaves a gap for that metric. The summary includes all matched days regardless of training and cannot establish a workout's effect.

In **Explore similar mornings**, the list shows the first available metric from **Next HRV**, **Next energy** and **Feedback**. Feedback pairs difficulty with satisfaction for each rated workout. Expand a day to read energy, soreness, motivation and feeling rested on the matched and following mornings when available. The list excludes unfinished sessions and workout feedback saved or edited on or after the reference date.

### Workouts on matched days

Expand **What happened next?** to see how matched sessions were rated. The rounded, time-weighted average HR zone is low for zones 1–2, moderate for zone 3 and high for zones 4–5. Difficulty comes from the check-in. Satisfaction and difficulty counts appear only for groups with saved version 2 responses. Missing, skipped and legacy ratings never count as negative responses.

**Report v3.4** shows up to three observations after you expand **What happened next?**. Training feedback uses rated workouts on matched dates. Tap an observation to see its supporting dates. Rated sessions show activity, time and both ratings. Follow-ups show the two dates, values and signed difference. The blue section identifies which days the follow-up covers. Feeling rested, HRV and resting HR each use their own complete comparisons. The preview uses recorded workout count or all matched days. It does not wait for six weeks of load history.

**Something familiar** shows up to five matched days with a saved morning check-in, rated workout or workout note. Swipe or tap a dot to switch days. **View day** reveals full notes in their original language, ratings, comparisons and workouts. Each card uses the next local morning even when the report shows +3 or +7 days. The section stays hidden without personal entries. Notes remain on the phone.

Open **Explore comparisons** for overall changes, check-in details and workout charts. The HRV comparison opens in **By count**. Each matched date contributes once to **No workout recorded**, **1 workout** or **2+ workouts**, using distinct workout IDs and local start dates even when intensity is mixed or unknown. Each group needs at least three paired days for the selected horizon. Each tab starts with details collapsed. Open **View details** for coverage, including smaller groups, or excluded load counts.

**By intensity** includes low, moderate and high average HR zone groups when each has at least three paired dates at the selected horizon. With two or more eligible groups, bars share a central zero and a common scale. Open **View details** for the full breakdown. Days with no recorded workout can appear alongside it or alone with the same minimum. Mixed and unclassified days remain in the details. This is a display threshold, not a significance test.

**By load** compares each matched day’s total points with its own preceding six weeks. It needs 12 fully scored training days. Low and High fall below the 25th and above the 75th percentile respectively. Typical includes both boundaries. See [relative daily load](adr/0008-relative-daily-load.md).

**How training felt** above the tabs highlights one intensity group with at least three rated sessions across at least two matched dates. This provisional threshold keeps a single busy day from generating a headline. Prefer the most ratings, then the most rated dates, then low, moderate and high average HR zone in display order. If a strict majority felt harder than expected, show that count. Otherwise show the satisfaction count. The sentence replaces the corresponding line in the selected group and stays the same across follow-up periods.

Each intensity group shows how many workouts used estimated intensity when applicable. If sport zones are missing, open **Zones** on a workout of that type. No usable readings can reflect either a missing association or limited Health access. A workout average alone cannot determine time in zones.

HRV is averaged over matched **days** with both readings at the selected horizon. Each day contributes once. Different intensity groups on one date produce a Mixed day. Unknown intensity or a workout crossing midnight makes the day Unclassified. A date without recorded workouts is separate from all intensity groups. These observations cannot establish the effect of a workout.

## Morning check-in

Rebuild the iOS development client after installing Expo SecureStore. Tap **Check in** without connecting Apple Health or the demo server. Rate energy, muscle soreness, motivation and feeling rested from 1 to 5. Higher soreness means more discomfort. Add up to 240 characters or leave the note empty.

On **Daily**, today's morning report card asks **How did you wake up?** before showing the report. After saving, a line under the report shows the time, energy and feeling rested with **Edit**. Earlier days show all four ratings and the note in the **Morning** step of the day story, read-only. Trends hides the check-in.

Choose **Skip and show the report** to dismiss the prompt. **Check in now** under the report reopens it. **Edit** lets you update or delete today's saved entry. Close and reopen the app to verify persistence. After loading the seven-day panel, select an earlier date to review a prior check-in. Only today's entry can be changed.

[Local storage decision](adr/0003-morning-check-in-storage.md)

## Read Apple Health data on an iPhone

Use a development build with Xcode, CocoaPods and a signing team that supports HealthKit. Expo Go can only show the demo. From the project root, run the following and select your paired iPhone.

```sh
cd deja-vu-app
bun install
bun run run:ios
```

The [local Swift module](adr/0006-swift-healthkit-series.md) in `modules/workout-heart` reads historical heart rate series. For an existing iOS project, run `(cd ios && pod install --no-repo-update)` from the app directory before rebuilding. A Metro reload alone keeps the old reader. Verify the **Heart rate zones** of an older workout in Daily, then compare the same reference date and ranking in **What happened next?**. Check exact dates as the refined ranking can change when more workouts qualify.

Rebuild the development client after changes to the iOS permission description. Tap **Read health data** to request read-only access to Sleep, Heart Rate Variability, Resting Heart Rate, Heart Rate, Cardio Fitness (VO₂ max), Workouts and, where available, Cycling Power. Each permission is optional. The panel works without the demo server and keeps results in memory on the device.

Tap a date to open its details. Swipe right on the daily metrics to move back one day or left to move forward. The latest day is on the right. Compare sleep with AutoSleep. For HRV, compare the sample count and mean against individual Apple Health SDNN entries from the displayed source during the listed sleep intervals. Sleeping HR averages heart rate samples during those same intervals. Both metrics require sleep records. See [ADR 0007](adr/0007-sleep-aligned-heart-metrics.md). For resting heart rate, check the last entry for that date. Tap **Refresh data** after new samples arrive. Missing permissions can look like missing data. See the [selection rules](product/mvp-diagram.md).

In **Daily**, use the arrows to move by a week or tap the date range to open the calendar. One, two or three dots indicate one, two or at least three recorded workouts. Choose **Today** to return to the latest week.

**Trends** opens with the date selected in **Daily**. Tap or drag across a chart to inspect all three metrics. A weekly point represents the week up to its last displayed day. Returning to **Daily** keeps your original date. Each chart has its own scale. HRV and resting HR lines break at missing readings.

- **7D**, **30D** and **90D** show daily HRV, resting heart rate and VO₂ max.
- **1Y** groups 365 days by Monday–Sunday weeks. The first and last weeks may be shorter. Each metric shows how many days contributed to its mean.

**VO₂ max** uses the latest valid Cardio Fitness estimate per local day from Apple Health. On days without an estimate, **Last** identifies the latest available value on or before that date within the loaded year. The line connects consecutive estimates across gaps. Only observed dates have markers. The annual view averages only measured days per week.

Within each day, compare the workout list with Apple Health. Check a day with multiple sessions, a day without any and a cycling workout with power data. Confirm sport, local start time, duration, distance and source. Refresh twice to check that sessions do not accumulate. A missing workout does not confirm a rest day.

## Personal baseline

In **Daily**, compare sleep duration, HRV and resting HR with the mean of the preceding 28 local dates. Each metric needs at least 14 valid days. Missing dates do not extend the window. The signed percentage is relative to the unrounded mean. When the sleep interval reaches the refresh time, partial HRV has no percentage. Today's sleep and resting HR can still change.

In **Trends**, the mint line shows the corresponding rolling mean. In **1Y**, each weekly point uses the 28 dates before the first displayed date of that week. Morning matching computes its own baselines at a common local cutoff.

## Workout heart rate

Rebuild the iOS client and allow **Heart Rate** when reading Apple Health. In **Daily**, tap a workout card and scroll to **Heart rate zones**. In **Similar mornings**, open **Zones** on a workout. Check the average and maximum against the source workout. If the summary is missing, the sheet can calculate the missing values from linked samples.

Choose **Set cycling zones** or **Set running zones** and enter the first bpm for Z2 through Z5. Save, reopen the sheet, and check another sport to verify the settings are independent. **Edit** updates the boundaries for all sessions of that type, including older ones. No thresholds are assumed.

Each bar shows the percentage of covered time in one zone, from Z5 down to Z1. Durations use m:ss or h:mm:ss. Recorded pauses and time outside the linked measurements are excluded. Explicit continuous readings retain their measured span. The normal gap limit is 30 seconds. A summary can exist without enough samples for a breakdown. [Calculation and storage decision](adr/0004-workout-heart-rate.md)

### HR intensity and training load

**Heart rate zones** in the workout sheet, or **Zones** in Similar mornings, shows a provisional estimate for a single workout. The app weights each zone number by covered time and rounds the mean to the nearest zone, with ties going up. Z1 through Z5 map to Recovery, Easy, Moderate, Hard and Very hard. The label describes heart rate intensity only. Check the separate time in Z4–Z5 for intervals that the mean can hide.

**High** means at least 80% coverage with gaps of at most 30 seconds. Only swimming gets a second pass with at least 50% coverage and gaps of at most 90 seconds. Successful second passes show **Estimated** in Zones, appear in the estimated count for their intensity group and flag affected weekly loads. The earlier reading represents each accepted interval. No readings means no classification. These experimental cutoffs measure data coverage only.

In refined morning matching, HR-based features that include estimated swims receive half weight. Duration and session count retain their usual weights. Current sport settings apply even to older sessions. Prior workout intensity contributes to training context when available.

**Training load** awards one point per covered minute for each zone level. For example, 30 minutes entirely in Z2 earn 60 points and three hours earn 360. Both sessions have the same HR intensity. Only observed intervals count, so missing coverage may reduce the score. Totals use full precision before display rounding. This provisional score describes one workout and does not estimate recovery or account for power.

### Recent training load

In **Daily**, **Load · 7 days** sums estimated points from the seven local calendar days before the selected date. The selected day is excluded. Compare a morning after a double session with the individual workout scores. The total is rounded once. When available, the dated link opens [Similar weeks](#training-comparisons) for the last complete Monday–Sunday week. Its dates can differ from the seven days behind the points. When space permits, the bars show one segment per workout in its sport color. A faint segment marks a missing score. A flat line means no recorded workout.

Without the link, the **4-week avg** can compare the rolling seven days with the mean of the four preceding, non-overlapping weeks. Each of the five weeks needs a recorded workout and a score for every recorded session. A missing profile, insufficient heart rate coverage or an unfinished session at midnight prevents a full comparison. A label such as **Based on 3 of 4 workouts** marks a subtotal. No recorded workouts means unknown load.

Current zone settings apply to all dates. Saving zones recalculates the row. Complete prior windows contribute to similar morning rankings.

## Training comparisons

Both comparisons run on the iPhone from Apple Health workouts of the previous 365 days. Later HRV, ratings and feedback never rank matches. Nothing is sent to the Mac or to AI models.

**Similar weeks** · In **Daily**, tap **Load · 7 days**. The last complete Monday–Sunday week is compared with 50 earlier weeks by training time, sport mix and daily pattern. The total counts all qualifying weeks. Up to five appear. A week qualifies only when every workout finished inside it and it has at least two training days. Training time must be within 25%, training days may differ by at most two and at least 70% of the sport mix must overlap. Each match shows time by day and sport, its load when every workout is scored, the longest stretch of consecutive training days when at least two, and the time logged in the following week. A complete profile shows load by sport for mixed weeks. With missing scores, the sheet shows how many workouts were scored and omits the weekly and sport totals. The Z4–5 percentage uses only recorded HR time from scored workouts. Each change in HRV, daily resting HR or energy needs at least three paired weekdays of its own. An empty following week has unknown training time.

**Similar workouts** · Tap a workout card in **Daily** to open the workout sheet. **Rides like this** lists up to six earlier workouts of the same sport within 20% of the duration. Conflicting indoor or swim settings exclude a match when both are known. Missing settings remain eligible. Rides with power also need average watts within 12%. Runs, walks and swims need average pace within 10%. Other workouts compare distance within 20%, or duration alone. A match ranks slightly higher when the same sport preceded it that day as preceded this workout, or when neither had an earlier session. The heart rate trail places this workout among the shown matches only. Expand the closest matches for workout feedback and the two mornings around each session. When available, each morning shows HRV, energy, muscle soreness, motivation and feeling rested. Higher soreness means more discomfort. The selected day and later mornings are excluded.

Paired daily resting HR is labelled separately from overnight HRV. In the morning report, rides with similar duration and power can still be compared by how often they felt harder than expected when heart rate is missing or similar. For the narrower paired comparisons in the morning report see [current evidence rules](product/morning-report.md#current-evidence-rules).

Expanded sessions can show average HR in thirds of recorded time and the percentage in zones 4–5. Gaps do not count as exercise time. With at least 30 distinct cycling power readings across eight or more tenths of the session, the middle 50% of samples gives a sense of variation around the average. Both views use recorded data and leave workout intent to the athlete.

**Settings → Report coverage** flags possible duplicates when different workout IDs share a known sport and exact start and end times. Three IDs in one slot count as one possible duplicate group. The app keeps all three workouts.

**Check the last 30 mornings** runs a local simulation for the previous 30 calendar days. It uses sleep and HRV to match mornings at a common noon cutoff, then compares earlier recorded workouts. Each historical run excludes that day's workouts and all later days. Each matched morning has three seconds for its local comparison. The count of paired difficulty comparisons uses earlier workout ratings. Timeouts, failed checks and mornings with rating read errors are reported separately. Replay excludes morning check-ins, notes and AI calls. It uses records available today, so edits or delayed imports can change a later run. The counts describe coverage. They cannot establish whether the observations were useful.

A recurring topic means the same sport and comparison type appeared in the previous five calendar days, even if the figures changed. A skipped duplicate counts a morning when at least one candidate repeated an earlier statement.

## Post-workout check-in

Each workout card on **Daily** asks **How did it feel?** until it is rated or skipped. Tap a face to open the check-in with that answer chosen, or tap the card and use **How it felt** in the workout sheet. Rate satisfaction (**Disappointed**, **Neutral**, **Satisfied**) and difficulty relative to your expectations (**Easier than expected**, **As expected**, **Harder than expected**). Both answers are required to save. Add an optional note or skip the check-in. A skipped session can be rated later via **Check in now** in the workout sheet. A rated card shows the satisfaction face.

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

The demo requires no credentials. Keep service keys in `deja-vu-bff/.env` only. Use a separate Deja Vu cluster for Qdrant.

## Semantic recall in Daily

[ADR 0021](adr/0021-morning-note-embeddings.md) selects OpenAI `text-embedding-3-large`, Qdrant Cloud and GPT-5.4 mini for candidate verification. The Mac needs no local model for this pipeline. Pairing alone grants no indexing permission.

With **Share data with AI** enabled, a new Daily AI report can recall one earlier morning from a current indexed note. Search uses the earlier eligible revisions available at the same local time, up to 700. Up to five original notes go to the verifier. A confirmed match can contribute readings, workouts, feedback and next-morning ratings. It never changes physiological counts. Missing data, an unavailable index or a 10-second recall timeout leave the ordinary report path available. Reopening a cached report does not run retrieval again.

### Morning note import

[AI sharing](#ai-report-privacy-on-iphone) includes eligible historical notes. Configure the paired listener with `OPENAI_API_KEY`, `QDRANT_URL` and a collection-scoped read/write `QDRANT_API_KEY`. Enable `PRIVATE_MEMORY_ENABLED` and `PRIVATE_REPORTS_ENABLED` on the Mac and both matching `EXPO_PUBLIC_` flags on iPhone. Restart the listener and reload JavaScript. Keep service keys on the Mac.

## Check Qdrant Cloud on the Mac

Set `QDRANT_URL` to the HTTPS cluster endpoint and `QDRANT_API_KEY` to a Database API key with collection management access in `deja-vu-bff/.env`. Run `bun run check:qdrant` in `deja-vu-bff`. The check creates a unique `deja_vu_probe_` collection, writes two synthetic vectors, checks the nearest match and removes the collection. After an interrupted check, inspect the cluster for leftover probes. No embedding service or phone is involved. Neither BFF startup nor offline tests run this check.

Run `bun run prepare:qdrant` in the BFF to provision the persistent `deja_vu_morning_notes_v1` collection. It creates the collection only when absent, then checks the 3072-dimensional cosine configuration. It never writes notes, replaces a collection or calls OpenAI. Keep management access limited to provisioning and use a collection-scoped key for future synchronization.

## Component documentation

Run `bun run storybook` in `deja-vu-app` and open http://localhost:6006. Keep stories in a `__stories__` directory inside the feature, like tests. For example, `src/health/__stories__/ZoneDistribution.stories.tsx` covers `src/health/ZoneDistribution.tsx`. Modules directly under `src` use `src/__stories__`. Stories use fictional data only. Storybook renders through react-native-web, so check visual changes on an iPhone as well. See [ADR 0017](adr/0017-storybook-component-docs.md).

**Pages → App** runs the whole app on a fictional athlete. HealthKit and SecureStore are mocked, so check-ins stay in memory. Restart Storybook after changing `.storybook/main.ts`. If stories fail with “Failed to fetch dynamically imported module”, delete `node_modules/.cache/storybook` and start it again.

To publish to Chromatic by hand, run `CHROMATIC_PROJECT_TOKEN=<token> bun run chromatic`. Keep the token out of Git. On GitHub, the Chromatic workflow reads it from the `CHROMATIC_PROJECT_TOKEN` repository secret.

## Private BFF pairing on the Mac

The private listener is separate from the fictional HTTP demo. It supports pairing and token checks by default. The iPhone panel is opt-in. Personal reports remain disabled.

From `deja-vu-bff`, set `TLS_CERT_FILE` and `TLS_KEY_FILE` in the ignored local environment to paths to a PEM certificate chain and its private key outside Git. The client must trust the certificate and the hostname must match. The default listener is `https://127.0.0.1:3443`. Use `PRIVATE_HOST` and `PRIVATE_PORT` for a different interface and port. Keep certificate verification enabled.

| Command                      | Effect                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `bun run private:bff serve`  | Start the HTTPS listener.                                                                                          |
| `bun run private:bff pair`   | In a second interactive terminal, replace any pending code with a single-use code valid for five minutes.          |
| `bun run private:bff revoke` | Revoke all paired devices and cancel the pending code.                                                             |
| `bun run private:bff stats`  | Print 30-day calls, tokens, estimated cost, latency, unsettled reservations and the 20 latest validation findings. |

### Verify pairing on an iPhone

1. Use a Mac interface reachable from the phone on a trusted network. Set `PRIVATE_HOST` to that interface address. The loopback default only works on the Mac. Start the listener with the command above.
2. In `deja-vu-app/.env.local`, set `EXPO_PUBLIC_PRIVATE_BFF_URL=https://training-mac.local:3443` using your own hostname from the certificate. Use only an HTTPS origin. This value is public in the bundle. Keep codes, keys and tokens out of it. Without this setting the panel stays hidden.
3. Restart Metro and reload the existing iOS development build with SecureStore. Tap the gear at the top right and open **Settings → Mac connection**. Confirm the displayed address before entering a fresh code from the Mac. Tap **Pair iPhone**, then **Check connection**. Expect “Your Mac accepted this iPhone.” Restart the app and check again to verify Keychain persistence.
4. Stop the listener and check again. Expect a connection error with the saved pairing intact. Confirm an untrusted certificate or hostname mismatch also fails. Restore the trusted listener and check again.
5. On a test server, run `bun run private:bff revoke` (affects all devices). **Check connection** should now remove the rejected token and offer pairing again. The old code must fail. **Forget on this iPhone** only removes the local token for the configured address.

The pairing client submits a JSON object with a `code` field to `POST /v1/pair`. A successful exchange returns a bearer token once. Check it with `GET /v1/device` using the Authorization header. Avoid logging codes or tokens. Pairing grants no permission to send health data.

Bun creates `~/Library/Application Support/DejaVuBFF/private.sqlite` on first use. Pairing stores hashes. Report calls add technical usage and content-free validation findings. Expiry runs on startup and hourly while serving. To browse the tables, open a copy or use `sqlite3 -readonly` and avoid editing them by hand. Tests use temporary databases, OpenSSL and an ephemeral loopback port.

### AI report privacy on iPhone

After pairing, **Settings → Mac connection → AI privacy → Share data with AI** covers reports, verification and morning note indexing. Older preferences grant no access. Turning it off preserves originals and queues cloud vector deletion. Reconnect to the same Mac and open the app to retry. A one-time import grants no ongoing permission. Use **Remove previously imported data** to remove those vectors while sharing is off.

### Morning Report integration

The default build keeps Daily local. Inspect **Report → DailySummary** in Storybook for fictional AI, loading, edit, limit and failure states. In the gated flow, today’s active Daily waits for a check-in or **Skip and show the report** and the matching weekly load snapshot. A late check-in stays separate. Local observations remain available during generation. A verified narrative offers **View local summary** when there are local observations to reveal. Counts, HRV controls and Explore stay in place.

Identical snapshots reuse the last report in memory. After relaunch or an edit, Daily can show today’s latest saved version with its original save time. **Update AI report** requests a new version. Keychain retains the local day, request ID and automatic retry status. An unreachable server can be retried on reopening Daily with the same ID. The [mobile session tests](../deja-vu-app/src/recall/__tests__/reportSession.test.js) run without OpenAI.

### Private report endpoint

The optional HTTPS route `POST /v1/reports` is unavailable by default. Keep `PRIVATE_REPORTS_ENABLED` unset. Setting it to `true` with a server-side OpenAI key enables potentially paid calls. [Transfer requirements](adr/0019-private-ai-reports.md#transport-and-storage) and explicit authorization still apply. Keep the independent Expo flag `EXPO_PUBLIC_PRIVATE_REPORTS_ENABLED` unset as well. Preview preferences never grant transfer permission. Live mode requires fresh choices for the paired Mac.

The [request contract](../deja-vu-bff/src/private/context.ts) takes a paired bearer token and up to 64 KiB of JSON. Provide a random UUID `id` reused on retry, `mode` (`automatic` or `manual`), local `day` (YYYY-MM-DD), `consent` (reports, notes and explicit `verification: true`) and only the V2 `context`. Keep lookup maps on device. The client must omit notes without permission. The BFF rejects inconsistent input before calling the provider.

[Sol and GPT-5.4 mini](adr/0020-structured-report-verification.md) receive the same approved evidence. Mini also receives the draft. Enable live permissions again for this workflow. A successful response contains the same ID, `similarMornings` and two nonempty sentence arrays, `today` and `history`. The client checks the envelope and current snapshot before display. Keep the local summary for every failure or stale response.

Duplicate IDs return 409 and limits return 429. Unsupported sentences are removed individually. Invalid model output or an empty section returns 502. Provider failures or unknown usage return 503. Inspect content-free [findings](adr/0019-private-ai-reports.md#transport-and-storage) with `bun run private:bff stats`. Restart the listener after updating the BFF.

Configure `REPORT_DAILY_AUTO`, `REPORT_DAILY_MANUAL` and `REPORT_MONTHLY_USD` in Railway Variables for Stable or in the ignored BFF environment for Dev. See [defaults](plan/roadmap.md#v60--private-reports) and [accounting](adr/0019-private-ai-reports.md#spending-and-retries). The [loopback test](../deja-vu-bff/src/private/__tests__/server.test.ts) injects a simulated provider and uses temporary credentials.

## Local report history

Rebuild the iOS development client for SQLCipher. When updating an existing native project, run `bun run expo prebuild --platform ios --no-install` in the app package before installing pods and running `bun run run:ios`. Preserve any custom native changes before regenerating the project. Restart the BFF with matching code. A successful response now includes `writer.model` and `writer.promptVersion` for local history.

Open **Settings → Report history** to read saved versions offline or filter by **Useful**. Each new saved AI report accepts one choice on Daily or in history. **Dismiss** leaves it unrated. The phone records when you choose **Useful** or **Not useful** starting in v9. Earlier choices stay visible without a rating date. Your votes stay on the phone and do not influence which comparisons appear. Editing or deleting a note does not change older reports that may paraphrase it. Use **Delete report** or **Delete all AI reports** to remove text, votes and linked snapshots. Check-ins, workout feedback and Apple Health records stay intact. See [storage](adr/0018-sqlite-and-semantic-recall.md#report-history).

Expand the latest AI report to see **Recent reports** once reports exist on at least two dates. It uses the newest AI report on each of up to 14 dates. Training variety counts distinct combinations of sport and comparison among reports with a known Training topic. Two cycling reports with the same comparison count as one topic across two reports, even with different wording. Local comparison outcomes distinguish completed searches, three-second timeouts and errors where recorded. Completion alone does not imply a comparison was shown. When Training and Recovery both have source dates, check how often Recovery adds a date outside Training. An additional date alone cannot establish that the second section was useful.

## Verify changes

Keep tests in a `__tests__` directory inside the feature they cover. For example, `src/health/__tests__/metrics.test.js` covers `src/health/metrics.ts`. Modules directly under `src` use `src/__tests__`. Keep the `.test.js` or `.test.ts` suffix so Bun discovers the files.

Run `bun run typecheck` and `bun test` in each package. Use `TZ=Europe/Warsaw bun test` in the app to exercise both daylight saving transitions.

[Product vision](product/target-diagram.md) · [MVP data flow](product/mvp-diagram.md) · [iPhone checks](product/iphone-checks.md) · [Architecture decisions](adr)
