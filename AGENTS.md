# Working on Déjà Vu

Start with [current state](doc/agent/current-state.md) and `git status -sb`. Read the [agent context](doc/agent/context.md) for product direction, UI principles, past decisions and the planned report. Read the relevant code, tests and linked decisions for the requested change.

## Collaborating

- For release work, check the [agreed release plan](doc/plan/roadmap.md#release-plan) before choosing the next step. Use its version numbers in progress reports and handoffs. Update status and verification evidence there when a milestone is complete.
- Discuss work with the owner in Polish. Write UI copy, code, tests, comments, commits, diagrams and documentation in English. Preserve user-entered notes in their original language.
- Keep each change independently testable. Combine small related steps when the next step does not depend on device feedback or an unresolved decision. Explain what changed, where to see it on iPhone, what was verified and whether a native rebuild is needed.
- After completing and verifying each independent task, commit it separately and push to the current branch's upstream without waiting for another request. Use English Conventional Commits with an imperative subject, for example `feat(reports): add optional notes`. Leave unfinished work out of the commit.
- Preserve existing work, including concurrent edits by other agents. Review the staged diff, including individual hunks in shared files, and check outgoing commits before pushing. Include only your own task's changes. Keep credentials, personal health records, screenshots and local environment files out of Git.
- Replace outdated items in the handoff after significant milestones. Keep one current handoff and leave history in Git. Record architecture and scoring decisions in [ADRs](doc/adr) and update [Mermaid flows](doc/product/mvp-diagram.md) when data paths change. Distinguish current behavior from [future ideas](doc/product/target-diagram.md).

## Project skills

Use these skills automatically when the task reaches the matching stage. The owner can also invoke a skill by name or with `$skill-name`. Briefly announce each skill on first use, read its linked instructions and follow them. Apply multiple relevant skills in order as the work progresses.

| Skill | When to use it |
| --- | --- |
| [`$grill-me`](.agents/skills/grill-me/SKILL.md) | Before designing a substantial feature, integration, architecture or data boundary, and when asked to stress-test a plan. Check the code and settled decisions first. Ask one unresolved question at a time with a recommendation. Skip the interview for routine changes with clear requirements. |
| [`$create-adr`](.agents/skills/create-adr/SKILL.md) | When an architecture, privacy, scoring or report evidence decision is made, or when revising ADRs. Update the governing record or use the [template](doc/adr/template.md) for a new one. |
| [`$ai-evaluation`](.agents/skills/ai-evaluation/SKILL.md) | When changing prompts, writers or the evidence supplied to them, assessing report claims or preparing evaluation examples. Start with [saved fictional trials](doc/experiments/ai). |
| [`$code-review`](.agents/skills/code-review/SKILL.md) | After implementing a code change, before handoff or commit, and for explicit review requests. Review the scoped diff including new files. Recheck any fixes. |
| [`$repo-audit`](.agents/skills/repo-audit/SKILL.md) | For repository-wide or package audits of reachability, dependencies, duplication, abstractions or critical flows. Keep the audit read-only and separate from any requested fixes. |

## Product and interface

Help an athlete answer “Have I felt like this before? What did I do, and how did it go?” Favor short, specific observations with counts. Avoid causal claims, predictions and training prescriptions.

- Keep everyday views compact. Use existing typography, dark panels and [palette](deja-vu-app/src/colors.ts). Show meaningful comparisons before technical details. Keep individual dates available on demand.
- Preserve weekday labels and the selected reference date. Show a zero difference explicitly. Omit comparisons with missing inputs. Keep diagnostic reasons and scoring components internal.
- Avoid scroll jumps. Use the shared [Skeleton](deja-vu-app/src/Skeleton.tsx) when a delayed section would shift the layout. Keep existing data visible during refresh. Respect reduced motion, accessibility labels and larger text.

## Engineering

- Use Bun in each package. The app uses Expo, React Native and TypeScript. Keep calculations testable separately from React components and HealthKit queries. Use [the Swift module](doc/adr/0006-swift-healthkit-series.md) for linked workout series.
- HealthKit reads, matching, check-ins and personal reports stay on the phone. The [BFF](doc/adr/0002-mobile-bff.md) serves fictional demo data. The optional private report endpoint can incur charges. Paid trials on fictional data may run without asking when the task needs them, up to $1 per task and within the BFF monthly budget. Report the call count and cost afterward. Sending personal data requires the owner's consent through the in-app AI settings or an explicit request. Before widening the personal data sent, document scope, consent, authentication, TLS, logging, retention and deletion in an ADR. Keep service keys server-side.
- Respect local calendar dates and daylight saving changes. Preserve missing data and distinguish sessions, days, rated sessions and paired readings. A day can have zero, one or multiple workouts. Check-ins are optional. Missing workouts alone cannot establish rest.
- Keep later observations out of matching. Use the same selected matches across follow-up periods. Keep expensive reads lazy, batched and cancellable.
- Put tests in feature-local `__tests__` directories. For code changes, run `bun install` when dependencies are missing, then `TZ=Europe/Warsaw bun test` and `bun run typecheck` in each affected package. Check both packages when shared report contracts change. Run `git diff --check` at the root.
- For new or changed presentational states, add or update [Storybook](doc/adr/0017-storybook-component-docs.md) stories in feature-local `__stories__` directories. Use fictional data only. Run `bun run build-storybook` in `deja-vu-app` and check the affected stories.
- For app integration changes, check the iOS bundle with `CI=1 EXPO_OFFLINE=1 bun run expo export --platform ios --output-dir dist` in `deja-vu-app`. Verify HealthKit behavior and visual changes on an iPhone development build when available. Bundle export alone cannot verify either. See [setup](README.md).
