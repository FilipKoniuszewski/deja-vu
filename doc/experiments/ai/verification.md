# Choosing a sentence verifier

On 18 December 2026 both candidates received the same fictional evidence and numbered sentences. [Cases](../../../deja-vu-bff/src/private/__tests__/fixtures/verification.ts) 0–5 have binary labels assigned before calling the models. The models never saw the labels. Cases 6–9 reuse the first four contexts with new Sol prose. [Results](verification-2026-12-18.jsonl) include parsed outputs, token usage, estimated USD and elapsed milliseconds. No personal inputs were used.

We used the Responses API, strict schemas, low reasoning, a 1,024 token output cap, no tools, no retries and response storage disabled. Both candidates alternated going first. All 24 requests completed and parsed. Cost estimates use the standard short-context [OpenAI rates](https://developers.openai.com/api/docs/pricing/).

| Model                     | Calls | Accepted correct | Accepted incorrect | Mean seconds | Estimated USD |
| ------------------------- | ----: | ---------------: | -----------------: | -----------: | ------------: |
| GPT-5.4 nano (2026-03-17) |    10 |            18/18 |               0/19 |        2.156 |    0.00577145 |
| GPT-5.4 mini (2026-03-17) |    10 |            18/18 |               0/19 |        1.506 |    0.01766475 |
| GPT-6.2 Sol (writer)      |     4 |                — |                  — |        1.825 |      0.011354 |

The table scores supported versus all other verdicts on the 37 predefined sentences. It does not measure reason-code accuracy. The four additional reports contained 14 sentences. Mini accepted all 14. Nano rejected one sentence in case 8 as unsupported. The cycling difficulty, satisfaction and running difficulty are all explicit in the two workout records. Mini also accepted the late edit with the correct time and an attributed subjective feeling of slow recovery. Both rejected a claim that HRV proves complete recovery.

Choose mini provisionally for the lower observed latency and the supported multi-workout sentence. At this volume the extra cost was about USD 0.00119 per check. Total estimated spend was USD 0.0347902. This was a small, unblinded pilot with repeated contexts. It cannot establish reliability on unseen reports. [Offline replay](../../../deja-vu-bff/src/private/__tests__/structured.test.ts) checks the saved verdicts and selection. On 23 December we [closed the local sentence verification trials](sentence-verifiers.md).
