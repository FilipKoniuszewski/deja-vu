# Development roadmap

1. **Morning report demo** — Show a report and expandable list from the BFF. The fixture contains five similar mornings, four workouts and three power targets met.
2. **Sleep on iPhone** — Build an Expo development client with HealthKit as in Triathlon Coach. Read seven nights of sleepAnalysis samples. Display duration and source for each night and compare against AutoSleep. Prefer AutoSleep when available. Otherwise select one Apple source. Include unspecified, REM, deep and core sleep. Exclude awake and in-bed intervals. Test midnight crossings, daylight saving changes, naps and duplicates. Keep missing data distinct from zero sleep.
3. **Heart metrics** — Display mean SDNN from midnight to 6 am, sample count and the latest daily resting heart rate. Verify both against individual Apple Health samples on the device.
4. **Workouts** — Show all sessions per day with optional average cycling power. Verify multi-session days and mirrored records on device. Planned power targets remain unknown until a source is verified. Keep outcome comparisons separate.
5. **Morning check-in** — Save or skip one local entry per day and review earlier ratings alongside HealthKit data.
6. **Post-workout check-in** — Collect optional feedback independently for each recorded workout. Track missing, skipped and rated sessions separately.
7. **Similar mornings** — Compare sleep and overnight HRV locally over the previous 365 days. Show eligible counts, individual differences and workouts for each matched date.
8. **What happened next?** — Review paired changes in overnight HRV and resting HR after 1, 3 or 7 days. Verify individual changes and coverage before comparing training groups.
9. **Training context** — Review average and maximum heart rate and estimated time in sport-specific zones. Compare the prior seven days of recorded load with the previous four weeks. Keep three-day and 28-day totals available for future matching. Validate coverage on device and add historical threshold versions before using intensity in outcome comparisons.
10. **Match quality** — Evaluate thresholds against the athlete’s history. Consider Qdrant and OpenAI when adding search across workout notes.

## History and trends

**Daily** displays seven days and keeps 28 additional days of sleep and heart metrics for personal baselines. Each mean requires at least 14 valid prior days for that metric. Move by week or choose a date from the calendar. **Trends** reuses all 35 dates and reads only additional heart measurements for longer ranges. The 7D and 30D ranges show daily values. The 90D range adds a trailing seven-day mean for complete windows. The 1Y range groups 365 local dates by calendar week and reports coverage for each metric.

The **Trends** view shows two compact line charts with aligned dates and independent scales. Tap a date to highlight both values, then switch to **Daily** to open the corresponding day.

- **HRV (ms)** — Mean SDNN from midnight to 6 am local time. Show sample count and mark incomplete windows.
- **Resting HR (bpm)** — Latest daily HealthKit estimate. Today's value may change. Keep it out of same-morning matching.
- Leave gaps for missing days. Keep the date axis fixed across both charts.

Evaluate **Sleeping HR** separately by matching heart rate samples to confirmed sleep intervals. This requires an additional read permission. [Apple's resting heart rate definition](https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/restingheartrate)

[AutoSleep](https://autosleepapp.tantsissa.com/faq/history-help) · [HealthKit sleep categories](https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis)

[Long-term product vision and data flow](../product/target-diagram.md)
