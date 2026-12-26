# From useful reports to a better model

**Local feedback implemented · Personalization deferred** · [Writer decision](../adr/0015-report-writing.md) · [Feedback decision](../adr/0016-report-feedback.md)

Daily keeps feedback on the iPhone. Use the [verified Sol pipeline](../adr/0020-structured-report-verification.md) as the reference for future comparisons.

### 1 · Ask once

> Was this useful?　👍　👎　 Dismiss

Save a positive vote with the exact report in a private **Useful** collection. Keep negative feedback separate. Dismiss hides the question for that report and leaves it unrated.

Starting with v9, only explicit **Useful** and **Not useful** choices on AI reports receive a local timestamp. Keep earlier votes visible in history and exclude them from evaluation. A report’s creation date cannot tell us when the athlete rated it. Count ratings per version and leave unanswered reports out. Current report selection ignores all votes.

### 2 · Review examples

Check each candidate against available original evidence. Exclude claims that cannot be reviewed from the retained snapshot. Verify the counts, dates, missing data and usefulness. Remove unsupported claims and exclude sensitive details. Using personal examples for training requires a separate opt-in. Prefer fictional examples where possible.

### 3 · Compare writers

Once reviewed examples cover common mornings and difficult cases, reserve unseen cases for testing. Train a model that supports fine-tuning. Compare it with its untuned version and Sol using the same inputs and blinded reviews.

### 4 · Switch only if it helps

Require accurate claims and at least the same privacy protections. Switch if the candidate is more useful, or equally useful at a lower cost, with acceptable latency. Otherwise keep Sol. Retain the local fallback.
