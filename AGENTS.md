# Working on Déjà Vu

## Everyday work

- Reply in the contributor’s preferred language. Write code, UI, documentation and commits in English. Preserve the language of personal notes.
- Start with [current state](doc/agent/current-state.md) and `git status`. Read the [context](doc/agent/context.md) and [roadmap](doc/plan/roadmap.md) when the change touches product direction or release scope. Read the relevant code, tests and diff before editing.
- Use Bun. Run the relevant tests and typecheck in affected packages. For a bug, reproduce the failing case first.
- Mention material limitations and any required iPhone rebuild. Leave documentation updates, project skill runs, and Storybook story updates and builds for a major milestone unless explicitly requested.
- Commit and push each completed, tested step to the current upstream. Review the staged diff and outgoing commits, use focused English Conventional Commits and exclude unrelated or unfinished changes.
- Keep routine work focused. Read relevant sections, summarize long tool output and avoid repeating unchanged checks. Reserve broad audits and full exports for milestones unless needed to diagnose or verify the change.

## Domain subagents

- Launch these subagents autonomously when relevant. Use fictional examples and keep personal records out of delegated prompts.
- Ask `data-integrity` to check changes to matching, calculations, time windows and the evidence behind comparisons.
- Ask `endurance-coach` to evaluate sports features and product decisions from an athlete’s and coach’s perspectives. Treat feedback as simulated and keep the app free of training advice.

## Always

- Preserve unrelated work. Keep secrets, local environments, screenshots and personal records out of Git. Keep production keys in sealed Railway Variables and Dev keys in the ignored `deja-vu-bff/.env` ([ADR 0022](doc/adr/0022-railway-production-backend.md)). Require explicit permission before sending personal data or expanding its scope. Reuse existing approvals without asking again. The approved in-app report scope includes aggregate HRV and rating changes after 3 and 7 days under the existing consent controls. Keep the paired dates local. Follow the [privacy rules](doc/adr/0019-private-ai-reports.md) and [AI consent](doc/adr/0021-morning-note-embeddings.md). Get approval before paid trials unless already authorized.
- Keep Daily compact, accessible and useful offline. Use the existing palette and typography. Preserve local dates, missing values and distinct counts for days, workouts and paired readings. Exclude later outcomes from matching. Avoid causal claims, predictions and training advice.

## Major milestone only

Run this checklist when closing a major version such as v6 before v7, or when a contributor explicitly declares a milestone. Minor and patch releases stay in everyday mode.

- Review accumulated changes and fill test gaps. Use relevant [project skills](.agents/skills) once for the milestone. Check Git status and review the scoped diff, including new files.
- In affected packages run `TZ=Europe/Warsaw bun test` and `bun run typecheck`. Check both for shared contracts. Run `git diff --check`.
- For UI changes update fictional Storybook stories, run `bun run build-storybook` and inspect affected views. For app integration run `CI=1 EXPO_OFFLINE=1 bun run expo export --platform ios --output-dir dist`. Check visual and HealthKit behavior on iPhone when available.
- Update the roadmap, handoff, relevant ADRs and diagrams together. Record remaining verification gaps.
- Group completed work into focused English Conventional Commits. Review staged hunks and outgoing commits. Push to the current upstream, excluding unrelated or unfinished changes.
