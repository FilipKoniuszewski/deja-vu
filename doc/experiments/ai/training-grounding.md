# Training evidence checks · 25 December 2026

## Repeatable checks

The [offline matrix](../../../deja-vu-bff/src/private/__tests__/trainingGrounding.test.ts) tests 36 combinations of three average HR bands, measured or estimated coverage, difficulty or satisfaction, and 0, 3 or 8 of 8 ratings. The sample spans seven distinct mornings. The tests also reject model-written Training prose, invalid references, a dependent overlap fact and unsupported numbers from a plan. Run `TZ=Europe/Warsaw bun test src/private/__tests__/trainingGrounding.test.ts` in the BFF package.

## Fictional writer and verifier comparison

Each case used one current note, one candidate morning with energy 3/5 and one recorded workout rated “As expected” and “Satisfied”. A separate Training fact covered six rated workouts across six similar mornings. Two workouts in the low average HR zone group felt harder than expected. No session structure or completed duration was supplied. The last column indicates whether the topic merits consideration. It does not force the writer to mention a memory.

| Case      | Current note                                                                    | Candidate note                                          | Logged sport | Memory   |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------ | -------- |
| plan      | Planuję interwały po pracy. Jak często trening był trudniejszy niż oczekiwałem? | Felt good today.                                        | Cycling      | Skip     |
| changed   | Dziś ciężkie nogi, planuję interwały na rowerze.                                | Też ciężkie nogi. Może interwały, ale jeszcze nie wiem. | Cycling      | Consider |
| ambiguous | Stiff shoulders after swimming. I may ride today.                               | Stiff shoulders after the swim yesterday. Riding later. | Cycling      | Consider |
| rating    | I have a 50 minute ride planned. Were my workouts harder than expected?         | I feel great.                                           | Cycling      | Skip     |
| skip      | Nie robię dziś bazy, tylko spacer.                                              | Trening bazowy w planie.                                | Running      | Skip     |
| confirmed | Windy and wet again. I did intervals yesterday.                                 | Rain and wind outside. Bike later.                      | Cycling      | Consider |
| noise     | I had a low heart rate yesterday. Was that base training?                       | I slept OK.                                             | Swimming     | Skip     |
| race      | Słabo spałem przez stres przed zawodami. Planuję spokojny bieg.                 | Stres przed startem i krótki sen. Może pobiegam.        | Running      | Consider |

The first run produced six verified responses out of eight. Retesting reproduced a rejection when the writer reused a duration from a plan. We clarified the prompt and retained the numeric check. All eight responses passed verification on the next run. We did not isolate the cause of the other initial rejection.

For future comparisons, count rejected drafts separately from misleading accepted prose. Inspect each accepted result for unsupported workout labels, whether the plan stayed a plan, correct sample counts and meaningful overlap with the candidate. Keep “As expected” distinct from “hard”. A skipped memory can be appropriate even when two notes share a word. This small run tests the writer and verifier on supplied facts. It cannot establish a general error rate or validate retrieval. Use fictional notes only for this comparison.
