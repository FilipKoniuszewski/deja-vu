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

## Review a morning report

Start with the [target experience and evidence rules](../product/morning-report.md). Before reading a draft, write down the athlete's question, one useful observation the evidence supports and one tempting inference it cannot support. Allow multiple good answers. Include a case where leaving a section out is the best answer.

Trace the observation from local records through selection, the approved writer input, verification, local edits and the displayed report. Check the linked dates. Record where a useful fact disappeared. A model cannot recover evidence it never received. A fallback or a timeout is a separate outcome.

- Check every claim against the evidence available at that step. Keep the reference morning, matched days, workouts, rated sessions and paired follow-ups distinct. Check directions, exact horizons, missing readings and late edits.
- For a joint claim, try two assignments that fit all the counts. Four harder and four disappointing sessions among eight can overlap in zero to four sessions. If every workout was rated, none were neutral and no harder session was satisfying, all four harder sessions must have been disappointing. Distinguish a logical implication from a required explicit joint count.
- A planned interval session and a recorded ride do not prove the intervals happened. A rise in HRV alone cannot establish recovery. Avoid advice, predictions and causal explanations.
- After factual review, ask what the athlete learned beyond the visible measurements. Compare the final text with the local summary. Check whether the most relevant experience survived and whether each extra sentence helps.

Compare one change at a time on the same fictional inputs. Record the revision, contract, model and settings when applicable. Keep related scenarios together and reserve unseen cases. Blind the review where practical. Separate attempted, failed, rejected, fallback and usable responses. Include latency and known charges for failed attempts in cost per usable result. Flag missing usage. A single example can expose a bug but cannot establish general usefulness.

[Early writing trials](../experiments/ai/openai-prompts.md) document earlier contracts. Use the actual inputs for the version under review. Follow [project approval rules](../../AGENTS.md) before paid calls, personal transfers or training.
