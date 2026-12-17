# From useful reports to a better model

**Planned** · [Writer decision](../adr/0015-report-writing.md) · [Feedback decision](../adr/0016-report-feedback.md)

Daily runs locally today. Use GPT-6.2 Sol with prompt C as the reference for future AI reports.

### 1 · Ask once

> Was this useful?　👍　👎　 Dismiss

Save a positive vote with the exact report in a private **Useful** collection. Keep negative feedback separate. Dismiss hides the question for that report and leaves it unrated.

### 2 · Review examples

Check each candidate against its original input. Verify the counts, dates, missing data and usefulness. Remove unsupported claims and exclude sensitive details. Using personal examples for training requires a separate opt-in. Prefer fictional examples where possible.

### 3 · Compare writers

Once reviewed examples cover common mornings and difficult cases, reserve unseen cases for testing. Train a model that supports fine-tuning. Compare it with its untuned version and Sol using the same inputs and blinded reviews.

### 4 · Switch only if it helps

Require accurate claims and at least the same privacy protections. Switch if the candidate is more useful, or equally useful at a lower cost, with acceptable latency. Otherwise keep Sol. Retain the local fallback.
