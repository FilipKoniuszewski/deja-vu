# Déjà Vu

**When did I last wake up feeling like this, and what happened next?**

Déjà Vu is an iPhone app that finds similar mornings in your Apple Health history. It combines sleep, heart rate variability (HRV) and training with short check-ins about how you felt.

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
- **Trends** puts a single reading in context. Select a point on a chart and switch back to Daily to explore that date.

You can also compare [workouts and training weeks](doc/guide.md#training-comparisons). Later outcomes never influence which matches appear. These comparisons describe your history and cannot establish what caused a change.

## Try it locally

With Bun 1.4.5 and Node.js installed, run the following from the repository root.

```sh
cd deja-vu-app
bun install
bun run storybook
```

Open [the morning report](http://localhost:6006/?path=/story/pages-app--today-after-skip) or browse **Pages → App**. The demo uses an in-memory history and runs without an iPhone, a backend or API keys.

For real Apple Health readings, follow the [iPhone setup guide](doc/guide.md#read-apple-health-data-on-an-iphone). You’ll need Xcode, CocoaPods and a signing team with HealthKit support.

## How it works

The [React Native app](deja-vu-app) uses Expo and a [Swift module](deja-vu-app/modules/workout-heart) to read HealthKit data. Morning matching, training comparisons and trends run on the iPhone and work offline.

Optional AI reports use a [Bun backend](deja-vu-bff) on a paired Mac. Enabling **Share data with AI** allows report inputs and eligible notes to be processed by external services. Read about [report privacy](doc/adr/0019-private-ai-reports.md) and [note indexing](doc/adr/0021-morning-note-embeddings.md) before enabling sharing.

[User and developer guide](doc/guide.md) · [Architecture decisions](doc/adr/README.md) · [Roadmap](doc/plan/roadmap.md) · [Contributing guidelines](AGENTS.md)
