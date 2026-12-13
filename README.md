# Déjà Vu

The morning report shows how past workouts went after similar nights. Tap **Compare mornings** to see the closest matches first. The demo uses fictional data and illustrative thresholds.

Use English for all interface copy, code comments, documentation, diagrams and architecture decision records.

## Run on the iOS simulator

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

Run `bun run typecheck` in each package and `bun test` in the BFF.

[Product vision](doc/product/target-diagram.md) · [MVP data flow](doc/product/mvp-diagram.md) · [Roadmap](doc/plan/roadmap.md) · [Architecture decisions](doc/adr)
