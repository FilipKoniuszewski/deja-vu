---
name: ai-evaluation
description: Evaluate Déjà Vu report quality, compare prompts or models, inspect synthetic scenarios and prepare reviewed examples for future fine-tuning. Use for ai-evaluation, oceń raporty AI, porównaj prompty or przygotuj zbiór treningowy.
---

# Evaluate report writers

Read [the evidence rules](../../../doc/adr/0009-report-observations.md), [writer decision](../../../doc/adr/0015-report-writing.md) and [feedback plan](../../../doc/plan/report-feedback.md). Check current commands in the BFF trial runner before running a comparison.

## Choose a mode

- **Offline review** · Default to the saved fictional outputs under `doc/plan/openai-*.json`. Rebuild corresponding inputs from `deja-vu-app/scripts/reportTrial.ts` or `reportScenarios.ts`. If versions differ, record the mismatch before interpreting the results. Run the relevant Bun tests in both packages.
- **Live comparison** · Only for an authorized paid trial. Use fixed fictional inputs and the BFF key. From `deja-vu-bff`, run `TZ=Europe/Warsaw bun run trial:openai` for the two original profiles, or append one flag. `--scenarios` compares models, `--prompts` compares A/B/C on Sol, `--selected` exercises the chosen route including local fallback. Confirm the request count and estimated cost from the current runner. Preserve failures and usage. Never silently rerun paid batches.
- **Dataset preparation** · Keep verified inputs, expected claims, forbidden inferences, reviewed output and provenance together. Separate train and held-out examples by athlete or scenario family. Positive feedback requires independent factual review. Dismissed reports are unrated. Do not use personal records or notes as fixtures. Any real training job needs a supported model, authorized data and an explicit request. Sol is currently the comparison baseline.

## Review every claim

1. Fix the criteria first. Keep inputs constant across arms, record prompt and model versions and vary one factor where possible. Blind the text review when practical.
2. Verify each claim using only what the writer actually received. Check timing, units, rated sessions versus days, denominators, missing inputs, zero changes and exact paired overlap. A statement that happens to match hidden fixture data can still be unsupported.
3. Reject fabricated counts, unsupported links, causal explanations, predictions or prescriptions. Check sparse fallback separately. Distinguish a rejected response from a transport failure.
4. Compare usefulness, brevity and readability among grounded reports. Record response lengths, elapsed times, usage and estimated costs including rejected drafts. Avoid ranking reliability from a single draw.
5. Report in Polish with concrete counterexamples, trade-offs, uncertainty and a recommendation. Keep saved research in English. Record an accepted change through create-adr. Evaluation alone does not authorize deployment or training.
