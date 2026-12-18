# Choosing the report writer

[All decisions](README.md) · **ADR 0015**

| Status | Date | Author(s) |
| --- | --- | --- |
| Accepted | 2026-12-17 | Filip Koniuszewski |

> **Decision** · Use GPT-6.2 Sol with prompt C for supported examples. Keep a local fallback for insufficient evidence.

## Context

The writer needs to summarize personal experience without inferring readiness or inventing relationships between different samples.

Production data transfer and automated publication remain outside this decision.

## Decision

| Setting | Choice |
| --- | --- |
| Model | `gpt-6.2-sol` |
| Reasoning | Low |
| Prompt | C · Endurance coach with personal context |
| Length | Two paragraphs, 45–60 words, maximum 85 |

The [original comparison](../experiments/ai/openai-prompts.md) composed prompt C from the coaching perspective, [shared brief](../../deja-vu-app/scripts/reportScenarios.ts) and personalization instructions. Reject empty or oversized responses.

### Writing rules

Describe one useful contrast today, what training felt like and one next-morning observation. Use explicit joint counts for overlap. Preserve session and day units. Current score levels and historical changes answer different questions. Never infer causes, prescribe training or predict recovery.

### Cited prose

The [private writer](../../deja-vu-bff/src/private/writer.ts) extends C with a sentence-level source contract. The [note trial](../experiments/ai/note-trial.md#evidence-review) found that fluent drafts could confuse a late edit with an absent entry or a withheld comparison with missing measurements. Sol writes original prose, including attributed English paraphrases of approved notes. Each sentence cites one server-provided observation in the reference or historical section.

The writer sees only projected evidence and no date lookups or client instructions. The [BFF checks](../../deja-vu-bff/src/private/writer.ts) each sentence in two tiers:

| Tier | Checks | Result |
| --- | --- | --- |
| Hard | Numbers, units and denominators, direction of change, paired and rated populations, timing (today, history, later entries), absence claims, advice, prediction, causation and generalization, sport and workout ratings, note attribution to its morning or session, and the iPhone display contract (sentence boundaries, the literal similar-morning count, 85 words) | Reject the entire draft |
| Soft | Paraphrased facts, punctuation, terms outside the cited fact, added descriptive words, exact note wording or quotation, more than one next-morning outcome | Show the report and keep a warning on the Mac |

Warnings capture wording that hard checks cannot rule out. After about two weeks of daily reports, review warnings and promote a rule to hard only where it caught a factual error. The checks use English patterns. They can still reject a correct paraphrase or miss a subtle unsupported inference. **View local summary** keeps the original observations available.

### Fallback

The [selected trial](../experiments/ai/openai-prompts.md) returned a local count summary when weekly load is incomplete or there are no eligible workout or next-morning observations. This conservative guard applies only to the trial.

A missing load measurement does not establish a missing workout. For personal reports, omit incomplete weekly load and comparisons derived from it before sending the request. Preserve verified workout counts and generate a report when the remaining evidence qualifies.

When no aggregate qualifies, a personal AI report may describe an individual [documented experience](0010-familiar-mornings.md) from the selected matches using only permitted evidence. Keep each session and its feedback together. Describe the specific occasion without generalizing or lowering [aggregate thresholds](0009-report-observations.md#report-eligibility). With no matches or no usable evidence, show the local summary and skip the AI request.

### Evidence

A [single-draw comparison of 18 fictional reports](../experiments/ai/openai-prompts.md) tested three prompts on Sol. All passed the length check and none prescribed or predicted. C was about 20 words shorter than A and B and kept the key contrasts. It also compressed one session-versus-day distinction and blurred incomplete load with missing workouts, which motivated the fallback. C changed several instructions at once, so its advantage cannot be attributed to the coaching role.

C is the preferred starting point, not a guarantee. Another draw can still overinterpret evidence, so check each claim before display. Offline tests cover prompt selection and routing, not semantic correctness. See [the data boundary](0002-mobile-bff.md) and [report context](0014-report-context.md).

## Consequences

### Easier

- Prompt C and the evidence rules let us refine report writing while keeping [report feedback](0016-report-feedback.md) independent of the model provider.

### Harder

- **Model constraint** · [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) does not support fine-tuning. OpenAI [closed self-service fine-tuning](https://developers.openai.com/api/docs/deprecations) on 2026-12-15.
- A future fine-tuning experiment needs a compatible model and a separately reviewed dataset. Follow the [comparison and replacement plan](../plan/report-feedback.md) before switching writers.
