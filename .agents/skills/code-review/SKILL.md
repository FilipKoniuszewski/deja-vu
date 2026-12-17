---
name: code-review
description: Review a diff, commit, pull request or local changes for regressions and conformance to intent. Use for code-review, zrób review zmian or sprawdź ten PR. For repository-wide cleanup use repo-audit.
---

# Review a change

Use two passes inspired by [Matt Pocock's review approach](https://github.com/mattpocock/skills/blob/main/docs/engineering/code-review.md). This project version works without tracker setup or parallel reviewers.

## Identify the change

- Honor the requested base and target. Resolve refs and inspect the merge base for branch reviews. For work in progress include staged, unstaged and relevant untracked source files. Exclude private notes and credentials.
- Report the actual scope. If empty or ambiguous, explain what is missing. Do not silently substitute the last commit.
- Recover expected behavior from the request, issue, relevant ADRs and tests. Mark gaps when intent cannot be established.

## Review twice

1. **Behavior** · Trace representative inputs through changed paths and callers. Check the user-visible result against intent. Try a counterexample, including sparse data, stale results, cancellation or a day boundary where relevant.
2. **Project standards** · Check AGENTS.md, type contracts, privacy boundaries, lazy native reads, accessibility, maintainability and test coverage. Verify changes to scoring against the governing ADR. Keep speculation and stylistic preferences separate.

Run relevant offline checks. Avoid paid experiments for ordinary review. Return findings first in Polish, ordered by impact, with file and line, trigger, consequence and a minimal fix or regression test. Identify existing issues separately. If clean, state what was checked and any remaining risk. Change code only when requested.
