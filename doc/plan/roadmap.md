# Development roadmap

1. **Morning report demo** — Show a report and expandable list from the BFF. The fixture contains five similar mornings, four workouts and three power targets met.
2. **Sleep on iPhone** — Build an Expo development client with HealthKit as in Triathlon Coach. Read seven nights of sleepAnalysis samples. Display duration and source for each night and compare against AutoSleep. Prefer AutoSleep when available. Otherwise select one Apple source. Include unspecified, REM, deep and core sleep. Exclude awake and in-bed intervals. Test midnight crossings, daylight saving changes, naps and duplicates. Keep missing data distinct from zero sleep.
3. **Heart metrics** — Display mean SDNN during recorded sleep, sleeping HR, sample counts and the latest daily resting heart rate. Verify these values against individual Apple Health samples on the device.
4. **Workouts** — Show all sessions per day with optional average cycling power. Verify multi-session days and mirrored records on device. Planned power targets remain unknown until a source is verified. Keep outcome comparisons separate.
5. **Morning check-in** — Save or skip one local entry per day and review earlier ratings alongside HealthKit data.
6. **Post-workout check-in** — Collect optional feedback independently for each recorded workout. Track missing, skipped and rated sessions separately.
7. **[Similar mornings](../adr/0005-personalized-morning-similarity.md)** — Rank 365 prior mornings using personal baselines, earlier training and optional ratings. Evaluate overall similarity and missing-data behavior on device.
8. **What happened next?** — Review paired changes in overnight HRV and resting HR after 1, 3 or 7 days. Compare session ratings and paired day-level HRV by intensity. Check coverage and mixed days on device.
9. **Training context** — Review average and maximum heart rate and estimated time in sport-specific zones. Compare the prior seven days of recorded load with the previous four weeks. Use complete prior training windows in morning matching. Validate coverage on device and add historical threshold versions before treating exploratory comparisons as stable historical classifications.
10. **Match quality** — Evaluate thresholds against the athlete’s history. Consider Qdrant and OpenAI when adding search across workout notes.
11. **[Déjà Vu Report v2](current-state.md)** — Summarize rated workouts by intensity with explicit counts and safeguards for sparse feedback.
12. **[Relative daily load](../adr/0008-relative-daily-load.md)** — Evaluate coverage and latency on device before adjusting the six-week baseline.
13. **Subjective recovery** — Compare paired morning ratings at each horizon and show changes in feeling rested by relative daily load.
14. **Report v3.3** — Verify automatic refinement and the supporting dates under each observation on device.
15. **Something familiar** — Review up to five personal experiences from the fixed matches and open their full details.
16. **Daily morning report** — Verify automatic startup, cache reuse, check-in updates and latency on device.

## History and trends

**Daily** displays seven days and keeps 28 additional days of sleep and heart metrics for personal baselines. Each mean requires at least 14 valid prior days for that metric. Move by week or choose a date from the calendar. **Trends** reuses all 35 dates and reads additional sleep and heart measurements for longer ranges. The 7D, 30D and 90D ranges show daily values. The 1Y range groups 365 local dates by calendar week and reports coverage for each metric.

The **Trends** view shows three compact charts with aligned dates and independent scales. Tap a date to inspect all three metrics, then switch to **Daily** to open the corresponding day.

- **HRV (ms)** — Mean SDNN during the selected sleep intervals. Show sample count and mark incomplete windows.
- **VO₂ max (mL/kg/min)** — Latest daily Cardio Fitness estimate from HealthKit. Connect available points and preserve dates without readings.
- **Resting HR (bpm)** — Latest daily HealthKit estimate. Today's value may change. Matching uses a separate morning cutoff.
- Leave gaps for missing days. Keep the date axis fixed across both charts.

Validate [Sleeping HR](../adr/0007-sleep-aligned-heart-metrics.md) in Daily and check its effect on refined matches. [Apple's resting heart rate definition](https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/restingheartrate)

[AutoSleep](https://autosleepapp.tantsissa.com/faq/history-help) · [HealthKit sleep categories](https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis)

[Long-term product vision and data flow](../product/target-diagram.md)
