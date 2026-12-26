# Format the repository with Bun

[All decisions](README.md) · **ADR 0023**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-26 | Filip Koniuszewski |

> **Decision** · Use `bun fmt` for supported files and automatically format staged JavaScript and TypeScript before commit.

## Context

Both packages already use [Bun](0001-bun-as-the-runtime-and-toolchain.md). Using its built-in formatter keeps formatting consistent across editors without another dependency.

## Decision

Run `bun fmt` at the repository root to format supported files or `bun fmt --check` to check them without writing.

Enable the [pre-commit hook](../../.githooks/pre-commit) once per clone with `git config --local core.hooksPath .githooks`. It runs `bun fmt --staged` on JavaScript and TypeScript, including JSX and TSX.

## Consequences

### Easier

- Git includes formatting fixes in the same commit.

### Harder

- Bun blocks the commit if a selected file also has unstaged edits. Resolve the partial selection before retrying.
