# Déjà Vu

**When did I last wake up feeling like this, and what happened next?**

Déjà Vu is an iPhone app that finds similar mornings in your Apple Health history. It combines sleep, heart rate variability (HRV) and training with short check-ins about how you felt.

<p align="center">
  <a href="https://filipkoniuszewski.github.io/deja-vu/"><img src="doc/images/demo.jpg" width="100%" alt="Watch the 55-second Déjà Vu demo with fictional training data"></a>
</p>

<p align="center"><a href="https://filipkoniuszewski.github.io/deja-vu/">Watch the demo</a> · 55 seconds · <a href="https://filipkoniuszewski.github.io/deja-vu/Deja-Vu-Familiar.mp4">Open MP4</a></p>

## App screens

<p align="center">
  <a href="doc/images/daily.png"><img src="doc/images/daily.png" width="32%" alt="Daily report with sleep, HRV, resting heart rate and 20 similar mornings"></a>
  <a href="doc/images/similar-mornings.png"><img src="doc/images/similar-mornings.png" width="32%" alt="Similar mornings with next-day changes and an earlier cycling session"></a>
  <a href="doc/images/trends.png"><img src="doc/images/trends.png" width="32%" alt="Seven-day trends for HRV, resting heart rate and VO₂ max"></a>
</p>

<p align="center"><em>Daily · Similar mornings · Trends</em><br>Rendered in Storybook with fictional data. Select a screen to enlarge it.</p>

## A morning in Déjà Vu

In the example above, you slept **6 h 51 min** and your HRV was **15% above your usual level**. Déjà Vu found 20 similar mornings in the previous year.

- **Daily** shows that HRV was lower the next day in 15 of those 20 cases. Only three pairs of check-ins recorded how rested you felt. Each observation shows its own count.
- **Similar mornings** lets you open an earlier day, revisit a workout and compare readings one, three or seven days later.
- **Trends** puts a single reading in context. Explore other dates on the charts without changing the day you selected in Daily.

## From a morning report to a training comparison

<p align="center">
  <a href="doc/images/morning-report.png"><img src="doc/images/morning-report.png" width="32%" alt="Morning report with a Something familiar section recalling heavy legs before a tempo run"></a>
  <a href="doc/images/similar-weeks.png"><img src="doc/images/similar-weeks.png" width="32%" alt="Similar weeks comparing running and cycling time across two Monday–Sunday charts"></a>
  <a href="doc/images/similar-workouts.png"><img src="doc/images/similar-workouts.png" width="32%" alt="Running details with a heart rate comparison against six earlier runs of similar duration and pace"></a>
</p>

<p align="center"><em>Something familiar · Similar weeks · Runs like this</em></p>

- **Something familiar** brings one earlier experience into the optional AI morning report. In this example, a tempo run felt harder than expected, yet you felt more rested the next morning.
- **Similar weeks** opens when you tap the bars beside **Load · 7 days** in Daily. Compare the last complete calendar week with up to five earlier weeks. See training time, consecutive training days and, where available, load by sport and the share of recorded HR time in zones 4–5.
- **Runs like this** opens from the [workout card below the report](doc/images/workout-card.png). Tap **6 runs like this** to compare average heart rate, then **See all 6 runs** to inspect individual sessions.

[Workout and week matching](doc/guide.md#training-comparisons) uses only information available at the time. Later outcomes never influence which matches appear.

The [morning report](doc/product/morning-report.md#current-evidence-rules) separates your ratings from measurements. A high average HR zone describes the recording. Only you can say whether the session felt harder than expected. See the [data flow](doc/product/mvp-diagram.md#current-daily-reports).

## How it works

The [React Native app](deja-vu-app) uses Expo and a [Swift module](deja-vu-app/modules/workout-heart) to read HealthKit data. Morning matching, training comparisons and trends run on the iPhone and work offline.

Optional AI reports use a [Bun backend](deja-vu-bff) hosted on [Railway](doc/adr/0022-railway-production-backend.md). The iPhone pairs with it once. During development the same backend runs on the Mac. Enabling **Share data with AI** allows report inputs and eligible notes to be processed by external services. Read about [report privacy](doc/adr/0019-private-ai-reports.md) and [note indexing](doc/adr/0021-morning-note-embeddings.md) before enabling sharing.

## Tech stack

### iPhone app

- **React Native · React · TypeScript** — Daily, Trends, check-ins and on-device comparisons.
- **Expo** — native development builds and over-the-air updates with Expo Updates.
- **Apple HealthKit** — read-only access to sleep, heart measurements and workouts.
- **Swift · Expo Modules** — a [native reader](deja-vu-app/modules/workout-heart) for historical workout heart rate samples.
- **SQLite · SQLCipher** — encrypted [report history](deja-vu-app/src/history) via Expo SQLite.
- **iOS Keychain · Expo SecureStore** — the database key and device pairing credentials.

### Private backend

- **Bun · TypeScript** — a [private HTTPS API](deja-vu-bff/src/private) for device pairing, report generation and note retrieval.
- **Zod** — runtime validation of incoming data and structured model responses.
- **SQLite** — device registrations, request limits and usage accounting via `bun:sqlite`. Report text stays out of this database.
- **Railway** — [production hosting](doc/adr/0022-railway-production-backend.md) over HTTPS with a persistent volume for SQLite. The service sleeps when idle and wakes on the next request.

### AI reports and semantic search

- **GPT-6.2 Sol** (`gpt-6.2-sol`) — drafts morning reports from the evidence prepared on the iPhone.
- **GPT-5.4 mini** — checks individual sentences against that evidence and reviews potential matches between morning notes.
- **OpenAI Responses API · Structured Outputs** — strict JSON schemas for [writing and verification](deja-vu-bff/src/private/structured.ts).
- **OpenAI `text-embedding-3-large`** — converts eligible morning notes into 3,072-dimensional vectors.
- **Qdrant Cloud** — stores those vectors and retrieves [similar notes](deja-vu-bff/src/qdrant) using cosine similarity.

### Local AI experiments

We [closed the local sentence verification trials](doc/experiments/ai/sentence-verifiers.md). GPT-5.4 mini accepted 2 unsupported claims in the final fictional comparison. Gemma 3 12B accepted 13. We kept GPT-5.4 mini for production reports.

### Testing and delivery

- **Bun test · TypeScript** — automated tests and type checks for both packages.
- **Storybook · React Native Web · Vite** — interactive previews with fictional health data.
- **Chromatic** — visual regression checks for UI components.
- **GitHub Actions** — continuous integration and manually triggered deployments to Railway and the iPhone.
- **Docker · Docker Compose · GitHub Container Registry** — CI builds the backend image and tests it in a container. Railway builds production from the same Dockerfile.

## Storybook 

With Bun 1.4.5 and Node.js installed, run the following from the repository root.

```sh
cd deja-vu-app
bun install
bun run storybook
```

Open [the morning report](http://localhost:6006/?path=/story/pages-app--today-after-skip) or browse **Pages → App**. The demo uses an in-memory history and runs without an iPhone, a backend or API keys.

For real Apple Health readings, follow the [iPhone setup guide](doc/guide.md#read-apple-health-data-on-an-iphone). You’ll need Xcode, CocoaPods and a signing team with HealthKit support.

[User and developer guide](doc/guide.md) · [Architecture decisions](doc/adr/README.md) · [Roadmap](doc/plan/roadmap.md) · [Contributing guidelines](AGENTS.md)
