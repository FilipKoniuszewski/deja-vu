# Déjà Vu

The morning report shows how past workouts went after similar nights. Tap **Compare mornings** to see the closest matches first. The demo uses fictional data and illustrative thresholds.

Use English for all interface copy, code comments, documentation, diagrams and architecture decision records.

## Read Apple Health data on an iPhone

Use a development build with Xcode, CocoaPods and a signing team that supports HealthKit. Expo Go can only show the demo. From the project root, run the following and select your paired iPhone.

```sh
cd deja-vu-app
bun install
bun run run:ios
```

Rebuild the development client after changes to the iOS permission description. Tap **Read health data** to request read-only access to Sleep, Heart Rate Variability, Resting Heart Rate, Workouts and, where available, Cycling Power. Each permission is optional. The panel works without the demo server and keeps results in memory on the device.

Tap a date to open its details. Swipe right on the daily metrics to move back one day or left to move forward. The latest day is on the right. Compare sleep with AutoSleep. For HRV, compare the sample count and mean against individual Apple Health SDNN entries from midnight up to 6 am from the displayed source. For resting heart rate, check the last entry for that date. Tap **Refresh data** after new samples arrive. Missing permissions can look like missing data. See the [selection rules](doc/product/mvp-diagram.md).

Within each day, compare the workout list with Apple Health. Check a day with multiple sessions, a day without any and a cycling workout with power data. Confirm sport, local start time, duration, distance and source. Refresh twice to check that sessions do not accumulate. A missing workout does not confirm a rest day. The morning report below this panel still uses demo data.

## Run the demo on the iOS simulator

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

Run `bun run typecheck` and `bun test` in each package. Use `TZ=Europe/Warsaw bun test` in the app to exercise both daylight saving transitions.

[Product vision](doc/product/target-diagram.md) · [MVP data flow](doc/product/mvp-diagram.md) · [Roadmap](doc/plan/roadmap.md) · [Architecture decisions](doc/adr)
