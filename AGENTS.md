# Working on Déjà Vu

## Everyday work

- Reply in the contributor’s preferred language. Write code, UI, docs and commits in English. Preserve the language of personal notes.
- Start with `git status -sb` and the [handoff](doc/agent/current-state.md). Inspect the relevant diff, code and tests. For product or release decisions, read the [context](doc/agent/context.md) and [roadmap](doc/plan/roadmap.md).
- Reproduce bugs before fixing them. In each affected package (`deja-vu-app`, `deja-vu-bff`), run relevant tests with `TZ=Europe/Warsaw bun test <path>` and `bun run typecheck`. Check both packages for shared contracts or cross-package imports.
- Keep checks focused. Reserve broad audits and full exports for milestones unless needed for verification. Report limitations and any required iPhone rebuild.

## Domain subagents

Delegate autonomously when relevant. Use fictional examples and omit personal records.

- `data-integrity` checks matching, calculations, time windows and evidence behind comparisons.
- `endurance-coach` evaluates sports features from athlete and coach perspectives. Treat feedback as simulated.

## Always

- Prefer Dev for unreleased changes. The owner authorizes local, read-only checks on the paired iPhone’s Stable app when real check-ins are needed. Keep records on the device. Stable release approval below does not authorize edits to personal records or new data transfers.
- Preserve unrelated work. Keep secrets, local environments, screenshots and personal records out of Git. Inspect only screenshots the owner identifies. Use sealed Railway Variables for production keys and ignored `deja-vu-bff/.env` for Dev ([ADR 0022](doc/adr/0022-railway-production-backend.md)).
- Require explicit approval for personal data transfers, expanded scope and paid trials, including fictional trials. Reuse existing approvals within scope. Follow [report privacy](doc/adr/0019-private-ai-reports.md) and [AI consent](doc/adr/0021-morning-note-embeddings.md). Approved reports may include aggregate HRV and rating changes after 3 and 7 days under existing consent. Keep paired dates local.
- Keep Daily compact, accessible and useful offline. Reuse the palette and typography. Preserve local dates and distinguish missing values from zero. Count days, workouts and paired readings separately. Exclude later outcomes from matching. Avoid causal claims, predictions and training advice.

## Finishing a stage

- Before closing a substantial code stage or major milestone, launch `simplifier` to clean up changed code and `test-engineer` to fill test gaps. Give them separate edit scopes. Then launch `reviewer` for a read-only review of the integrated diff. Resolve findings and rerun affected checks. At milestones cover the accumulated changes. Project skills complement these agents.
- The owner authorizes commit and push at the end of each completed and verified stage. Keep intermediate edits local. Treat a standalone task as one stage.
- Review the scoped diff including new files. Stage only completed work, inspect `git diff --cached` and run `git diff --cached --check`. Use focused English Conventional Commits. Review outgoing commits before pushing to the current upstream.
- When a stage changes the iOS app, the owner also authorizes deploying the verified app revision to Stable without another confirmation. Use the existing Frontend Deploy workflow and finish on the paired Mac. Follow the runtime compatibility check. Verify the release and distinguish publication from confirmed installation. Keep backend deployments and other releases manual.

## Major milestones

Only when closing a major version or an explicitly declared milestone, add these checks before finishing the stage. For routine work, update docs, run project skills and update or build Storybook only on request.

- Review accumulated changes, fill test gaps and use relevant [project skills](.agents/skills) once. Run full `TZ=Europe/Warsaw bun test` and `bun run typecheck` in affected packages. Run `git diff --check`.
- For UI changes update fictional stories, run `bun run build-storybook` in `deja-vu-app` and inspect affected views. For app integration run `CI=1 EXPO_OFFLINE=1 bun run expo export --platform ios --output-dir dist` there. Check [UI and HealthKit on iPhone](doc/product/iphone-checks.md) when available.
- Update the roadmap, handoff, relevant ADRs and diagrams together. Record remaining verification gaps.
