# Bun and the TypeScript toolchain

[All decisions](README.md) · **ADR 0001**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-13 | Filip Koniuszewski |

> **Decision** · Use Bun 1.4.5 in both packages. Metro bundles the app and Hermes runs it on iOS.

## Context

We maintain two small TypeScript packages. Triathlon Coach already uses Bun to run its API and install dependencies. Bun runs TypeScript directly. Its HTTP server, watch mode and test runner cover the needs of the morning report. Using the same commands across projects makes it easier to switch between them.

## Decision

| Task                                  | Tool      |
| ------------------------------------- | --------- |
| Install dependencies in both packages | Bun 1.4.5 |
| Run and test the BFF                  | Bun       |
| Bundle the app                        | Metro     |
| Execute on iOS                        | Hermes    |

## Consequences

### Easier

- The same Bun commands install dependencies and run tests in both packages.

### Harder

- Each package maintains its own `bun.lock`.
- Run `tsc` separately, keep Node.js for Expo tooling and test new SDKs for Bun compatibility.
