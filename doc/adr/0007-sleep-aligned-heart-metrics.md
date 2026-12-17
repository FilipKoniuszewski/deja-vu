# Overnight heart metrics

[All decisions](README.md) · **ADR 0007** · Accepted for on-device evaluation

> **Decision** · Use recorded sleep intervals for HRV and sleeping heart rate. Keep resting heart rate separate.

Updates the HRV window in [ADR 0005](0005-personalized-morning-similarity.md).

## Context

A fixed midnight to 6 am window misses early and late sleep and can include wake periods. The athlete wants to compare mornings after nights of different lengths and verify the underlying samples.

## Decision

Read sleep analysis from HealthKit on the phone. Prefer AutoSleep, falling back to one Apple source. Use the [main sleep block](../product/mvp-diagram.md#phase-2--local-sleep-history) between 6 pm and noon local time.

Merge overlaps, subtract explicit wake intervals from that source and retain gaps. A gap longer than 90 minutes separates blocks. Attribute the longest block to the wake date.

Include a sample when its start falls inside an asleep interval, including the start and excluding the end. Select one source per metric, preferring Apple, then the most valid samples and finally bundle ID. Average positive finite values with equal weight and round the mean once. Missing sleep or missing readings leave the corresponding metric empty.

### HRV

Use SDNN in milliseconds across Daily, Trends, personal baselines, matching and follow-ups.

Mark the selected block partial when it reaches its own local limit, even exactly. Use the earlier of noon and the applicable refresh or search cutoff on each date, independently of the batch end.

At equality the available interval cannot reliably distinguish a clipped night from a completed one. Keep partial daily values identifiable and exclude them from weekly HRV means, baselines, matches and [paired HRV](0012-hrv-recovery-context.md). Daily may have a later cutoff than a historical search.

### Other heart rates

- **Sleeping HR** uses heart rate samples in bpm. Daily queries the visible seven nights. On demand, [refined matching](0005-personalized-morning-similarity.md#sleeping-hr-in-the-refined-ranking) also reads eligible historical nights.
- **Resting HR** keeps the latest daily HealthKit estimate. Morning ranking retains its existing timestamp cutoff.

## Consequences

The Apple Health overview may aggregate different samples. Daily exposes the sleep intervals, HRV readings and source information under Data sources.

Recorded sleep can be incomplete or revised after sync. Older HRV values and match ordering can change on refresh. No stored check-ins are modified. Longer trend ranges now need sleep history.
