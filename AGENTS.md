# Working on Déjà Vu

Start with [current state](doc/agent/current-state.md) and `git status -sb`. Read the [agent context](doc/agent/context.md) for product direction, UI principles, past decisions and the planned report. Read the relevant code, tests and linked decisions for the requested change.

## Collaborating

- Discuss work with the owner in Polish. Write UI copy, code, tests, comments, commits, diagrams and documentation in English. Preserve user-entered notes in their original language.
- Deliver one small, testable feature at a time. Explain what changed, where to see it on iPhone, what was verified and whether a native rebuild is needed. Leave room for device feedback before moving to the next feature.
- Preserve existing work. Commit and push when requested. Keep credentials, personal health records, screenshots and local environment files out of Git.
- Replace outdated items in the handoff after significant milestones. Keep one current handoff and leave history in Git. Record architecture and scoring decisions in [ADRs](doc/adr) and update [Mermaid flows](doc/product/mvp-diagram.md) when data paths change. Distinguish current behavior from [future ideas](doc/product/target-diagram.md).

## Project skills

Use the relevant project skill for the requested scope. Each link points to its instructions.

| Skill | Scope |
| --- | --- |
| [`$grill-me`](.agents/skills/grill-me/SKILL.md) | Stress-test a plan one decision at a time. |
| [`$create-adr`](.agents/skills/create-adr/SKILL.md) | Create or align ADRs using the [project template](doc/adr/template.md). |
| [`$ai-evaluation`](.agents/skills/ai-evaluation/SKILL.md) | Check report claims against fictional inputs and compare writers. |
| [`$code-review`](.agents/skills/code-review/SKILL.md) | Review a change against intent and project standards. |
| [`$repo-audit`](.agents/skills/repo-audit/SKILL.md) | Audit reachability, dependencies and abstractions across packages. |

## Product and interface

Help an athlete answer “Have I felt like this before? What did I do, and how did it go?” Favor short, specific observations with counts. Avoid causal claims, predictions and training prescriptions.

- Keep everyday views compact. Use existing typography, dark panels and [palette](deja-vu-app/src/colors.ts). Show meaningful comparisons before technical details. Keep individual dates available on demand.
- Preserve weekday labels and the selected reference date. Show a zero difference explicitly. Omit comparisons with missing inputs. Keep diagnostic reasons and scoring components internal.
- Avoid scroll jumps. Use the shared [Skeleton](deja-vu-app/src/Skeleton.tsx) when a delayed section would shift the layout. Keep existing data visible during refresh. Respect reduced motion, accessibility labels and larger text.

## Engineering

- Use Bun in each package. The app uses Expo, React Native and TypeScript. Keep calculations testable separately from React components and HealthKit queries. Use [the Swift module](doc/adr/0006-swift-healthkit-series.md) for linked workout series.
- HealthKit reads, matching, check-ins and reports stay on the phone. The [BFF](doc/adr/0002-mobile-bff.md) serves fictional demo data. Before sending personal data off-device, revisit consent, authentication, transport, scope and retention. Keep service keys server-side.
- Respect local calendar dates and daylight saving changes. Preserve missing data and distinguish sessions, days, rated sessions and paired readings. A day can have zero, one or multiple workouts. Check-ins are optional. Missing workouts alone cannot establish rest.
- Keep later observations out of matching. Use the same selected matches across follow-up periods. Keep expensive reads lazy, batched and cancellable.
- Put tests in feature-local `__tests__` directories and Storybook stories in feature-local `__stories__` directories. Run `bun install` in the relevant package when dependencies are missing. Run `TZ=Europe/Warsaw bun test` and `bun run typecheck` there, then `git diff --check` at the root.
- For app integration changes, check the iOS bundle with `CI=1 EXPO_OFFLINE=1 bun run expo export --platform ios --output-dir dist` in `deja-vu-app`. Verify HealthKit behavior and visual changes on an iPhone development build when available. Bundle export alone cannot verify either. See [setup](README.md).
