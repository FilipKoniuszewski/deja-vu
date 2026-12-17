---
name: repo-audit
description: Audit the whole Déjà Vu repository or a package for dead code, unused dependencies, duplication and unnecessary abstractions. Use for repo-audit, repo-audi, audyt repo, martwy kod or zbędne zależności. Use code-review for a specific diff.
---

# Audit repository health

Start with the requested scope and working tree. Audit by default. Keep cleanup edits separate unless requested.

1. **Map entry points.** Inspect both package manifests, Expo configuration, app and BFF entry points, local Swift modules, CLI commands, scripts and tests. Exclude generated output, dependencies, credentials and private records.
2. **Trace reachability.** Follow imports, re-exports, dynamic loading, type-only consumers, native registration, config plugins and asset references. Search the entire repository, including documented manual commands and cross-package imports. For example, the BFF trial consumes fictional app scripts outside Metro.
3. **Check dependencies.** Match direct manifest entries to runtime, build, peer, native, development and test uses. A lockfile occurrence or an empty text search alone cannot establish that removal is safe. Check Expo autolinking before recommending removal.
4. **Review abstractions.** Look for duplicated policy, forwarding layers and options with no callers. Demonstrate a simpler design and name the behavior it must preserve. Keep boundaries that isolate HealthKit, time calculations or report evidence.
5. **Verify and prioritize.** Run affected offline tests and typechecks. Use existing tooling first. Record confirmed issues separately from candidates that need an iPhone or bundle check.

Report in Polish. For each important item include the file or package, evidence, impact, confidence, smallest safe change and verification step. Group related findings and recommend one first cleanup. Do not count file size alone as a defect.
