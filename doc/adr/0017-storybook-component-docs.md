# Storybook for component documentation

[All decisions](README.md) · **ADR 0017**

| Status | Date | Author(s) |
| --- | --- | --- |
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

An on-device Storybook was not chosen. It renders natively but offers weaker documentation and needs a separate app mode.

## Consequences

### Easier

- States such as read failures, too few pairs and estimated swims can be reviewed without a device or matching history.
- The static build is ready for Chromatic.

### Harder

- Web rendering approximates iOS. Fonts, shadows and text layout can differ, so visual changes still need an iPhone check.
- Stories must be kept in step with props. Chromatic will need an account, a project token outside Git and a review of snapshot limits.
