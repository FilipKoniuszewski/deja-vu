---
name: repo-audit
description: Audit Déjà Vu across the Expo app, native iOS modules and Bun backend. Find unreachable code, redundant dependencies, duplicated business rules, unnecessary abstractions and gaps in critical application flows.
---

# Repository audit

## Establish scope

Read [AGENTS.md](../../../AGENTS.md), the [handoff](../../../doc/agent/current-state.md) and relevant [decisions](../../../doc/adr/README.md). Record the revision and working tree. Cover both packages by default. For a narrower audit, still check consumers outside the requested directory.

Keep the audit read-only. Exclude secrets, personal records, generated builds and dependency internals from the source inventory. Inspect dependency metadata when needed. Use offline checks. Running paid trials or changing code requires a separate request.

## Trace the application

Build a map from entry points to consumers before flagging anything as unused.

| Surface     | Trace                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------- |
| Mobile      | Expo entry, screens, event handlers, hooks, lazy imports, assets and config plugins             |
| Native iOS  | Expo module registration, Swift module names, podspecs, optional native lookups and fallbacks   |
| Backend     | Server startup, routes, package scripts, CLI entry points and imports across package boundaries |
| Development | Tests, fixtures, type-only imports, manual commands in documentation and build tools            |

Check a production path end to end in each area under review. Follow a value from its source through transformations and caches to the rendered result. Compare actual behavior with the relevant ADR.

## Test each hypothesis

- **Dead code** — Trace imports, re-exports, string-based registration and indirect callers. Distinguish an unused export from an unused implementation. Check whether a test-only consumer exercises an intended public API. A missing search result is insufficient evidence.
- **Dependencies** — Account for each direct dependency in scope. Check peer requirements, Expo autolinking, native builds, plugins, scripts and type resolution. Identify the expected failure if removed. Mark unresolved cases for verification.
- **Duplication** — Compare inputs, units, thresholds and failure behavior. Show two concrete sites and an example where they could diverge. Different denominators in Daily and Explore may be intentional.
- **Abstractions** — Inspect forwarding layers, unused options and single-implementation interfaces. Show which call sites would simplify and what behavior must survive. Preserve useful seams around HealthKit, time calculations and evidence selection.
- **Correctness** — Probe missing versus zero values, multiple workouts per day, exact local dates across DST, shared measurements and historical cutoffs. Later outcomes must never affect matching.
- **Performance and privacy** — Trace repeated HealthKit reads, eager loading, cancellation, stale results after refresh and cache invalidation after edits. Check which fields reach storage, logs and network requests.

### False positives to rule out

Verify these paths against the current tree. They illustrate discovery mechanisms that static import scans can miss.

- The BFF report tests import fictional note fixtures from the app’s scripts directory.
- The workout reader resolves Swift code through an Expo module name.
- A recovery analysis script can be invoked directly from the documented audit procedure.

## Verify and report

Run the affected offline tests and typechecks from each package using the commands in AGENTS.md. Explain any missing device or bundle verification. A passing test suite alone cannot prove a deletion safe.

Lead with the highest-impact confirmed findings. For each, cite file and line, evidence, observable impact, confidence, the smallest safe change and a regression check. Separate uncertain candidates and explain exactly what would resolve each one. Close with coverage, checks run, remaining blind spots and one recommended first cleanup if warranted. Report a clean area explicitly when no issue is supported.
