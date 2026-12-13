# Déjà Vu

The morning report shows how past workouts went after similar nights. Tap **Compare mornings** to see the closest matches first. The demo uses fictional data and illustrative thresholds.

Use English for all interface copy, code comments, documentation, diagrams and architecture decision records.

## Read sleep on an iPhone

Use a development build with Xcode, CocoaPods and a signing team that supports HealthKit. Expo Go can only show the demo. From the project root, run the following and select your paired iPhone.

```sh
cd deja-vu-app
bun install
bun run run:ios
```

Tap **Read sleep** to request read-only access to Sleep. The panel works independently of the demo server. Tap **Refresh sleep** after new samples arrive. The app keeps the results in memory and sends no sleep data to the BFF.

Compare the displayed wake dates, durations and source labels with Apple Health and AutoSleep. Check a night recorded by both sources, a missing night and a denied permission. HealthKit does not distinguish denied reads from empty results. See [sleep selection rules](doc/product/mvp-diagram.md#phase-2--local-sleep-history).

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
