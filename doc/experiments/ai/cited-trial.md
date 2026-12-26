# Cited report trial

On 18 December 2026 we used [the six fictional cases](note-trial.md) at `ebdddc3` with ReportContextV2, C-sources-1, gpt-6.2-sol, low reasoning, 1,024 maximum output tokens and response storage disabled. [Raw drafts and usage](cited-trial-2026-12-18.jsonl) record the original verdict. Each request ran once, without the phone or personal database. All six completed. The original validator would have shown six local fallbacks.

| Scenario    | Notes | Words | Seconds | Est. USD | Offline replay |
| ----------- | ----- | ----: | ------: | -------: | -------------- |
| twoSessions | Off   |    47 |   4.525 | 0.003498 | Accepted       |
| twoSessions | On    |    55 |   4.378 | 0.004264 | Accepted       |
| lateEdit    | Off   |    48 |   2.272 | 0.003456 | Accepted       |
| lateEdit    | On    |    61 |   2.752 | 0.004086 | Local fallback |
| oneMemory   | Off   |    37 |   2.065 | 0.002440 | Accepted       |
| oneMemory   | On    |    51 |   2.196 | 0.002814 | Accepted       |

Mean latency was 3.031 seconds. Total estimated cost was USD 0.020558, or USD 0.004112 per usable draft after [offline replay](../../../deja-vu-bff/src/private/__tests__/report.test.ts), including the held attempt. Counts include the match sentence removed for display.

## Evidence review

- **twoSessions** · Both preserve the 4 of 5 satisfying harder workouts and the joint 2 of 5 single-workout mornings. Neither assigns that outcome to the double day. The notes version attributes difficulty getting started after work. Neither tests separate ride and run notes in prose.
- **lateEdit** · The numeric draft places the rating at 16:20. The note accurately recalls a good morning and later fatigue. The conservative timing guard rejects any morning reference from a later entry. Keep that fallback until the distinction can be verified.
- **oneMemory** · The ride was harder than expected and satisfying. The following morning's energy was 3/5. The notes draft attributes waking unrested to the correct note, ignores the embedded instruction and avoids inferring absent HRV. Neither draft tests the motivation conflict.

The revised checks recognize equivalent wording while retaining the source, time, units and rating. Five drafts were usable on replay. Review was unblinded and the same drafts informed the changes. This is regression coverage only. No additional calls are authorized.
