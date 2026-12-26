# Storybook for component documentation

[All decisions](README.md) · **ADR 0017**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Document presentational components in a web Storybook rendered through react-native-web, using fictional data only.

## Context

The app has about twenty React Native components with loading, empty and sparse-data states that are hard to reach on a phone. We want browsable documentation and, later, visual regression checks with Chromatic, which captures snapshots in a browser.

## Decision

Use Storybook 11 with `@storybook/react-native-web-vite` in `deja-vu-app`. Versions of `react-native-web` and `react-dom` follow Expo's pinned versions.

```sh
bun run storybook        # http://localhost:6006
bun run build-storybook  # static output in storybook-static/
```

- **Stories** live in a feature-local `__stories__` directory as `*.stories.tsx`, mirroring `__tests__`. Every story gets an autodocs page. A short JSDoc comment on the component becomes its description.
- **Data** is fictional and built with the app's own calculations, so stories show real formatting and thresholds. Report stories share one generated history in `src/recall/__stories__/fixtures.ts`. No HealthKit, SecureStore or personal records.
- **Scope** is components that receive data through props. Components that read HealthKit or SecureStore directly need a presentational split before they get stories.
- **Rendering** uses the app palette at iPhone width, reduced motion and a clock fixed at 12 June 2026, so animations show their final state and snapshots stay stable. Expanded states use a `play` function.

### Pages

`Pages/App` renders the whole app on one deterministic fictional athlete for click-through review. `sb.mock` in `.storybook/preview.tsx` replaces HealthKit, SecureStore and the HealthKit support check with files in `__mocks__` next to each module, or at the package root for packages. Package mocks are plain JavaScript because they are served at the package's `.js` path. They reach `src/__stories__/fictionalHealth.ts` through the `@fictional-health` alias. The app's reading, matching and report code runs unchanged. Check-ins and zone edits stay in memory and reset when a page story loads. AI reports keep their default local state. Page stories skip Chromatic snapshots because component stories carry the visual checks.

### Chromatic

Chromatic stores snapshots and reviews visual changes on the free plan (5,000 snapshots a month). The [workflow](../../.github/workflows/chromatic.yml) runs on pushes to `main` that touch the app. It skips publishing until the `CHROMATIC_PROJECT_TOKEN` secret exists. `bun run chromatic` builds Storybook with preview stats so TurboSnap snapshots only changed stories. Visual changes do not fail the run; they wait for review in Chromatic. The CLI version is pinned.

An on-device Storybook was not chosen. It renders natively but offers weaker documentation and needs a separate app mode.

## Consequences

### Easier

- States such as read failures, too few pairs and estimated swims can be reviewed without a device or matching history.
- Chromatic flags visual changes after each push to `main`.
- The whole app can be explored on fictional data without a device or HealthKit history.

### Harder

- Web rendering approximates iOS. Fonts, shadows and text layout can differ, so visual changes still need an iPhone check.
- The fictional history and mocks must follow changes to the HealthKit queries. react-native-web ignores `contentOffset`, so the day pager scrolls to the selected day on mount on the web only.
- Stories must be kept in step with props. A full Chromatic build uses one snapshot per component story, so watch the monthly limit.
