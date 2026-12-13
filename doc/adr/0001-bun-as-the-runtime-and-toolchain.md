# 1. Use Bun for the BFF runtime and project tooling

Date: 2026-12-13

## Status
Accepted

## Context
We maintain two small TypeScript packages. Triathlon Coach already uses Bun to run its API and install dependencies.

## Rationale
Bun runs TypeScript directly. Its HTTP server, watch mode and test runner cover the needs of the morning report. Using the same commands across projects makes it easier to switch between them.

## Decision
Use Bun 1.4.5 to install dependencies in both packages and to run and test the BFF. Expo uses Metro to bundle the app and Hermes to execute it on iOS.

## Consequences
Each package maintains its own bun.lock. We run tsc separately for type checking, keep Node.js for Expo tooling and test new SDKs for Bun compatibility.
