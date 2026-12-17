---
name: create-adr
description: Generate a new Architecture Decision Record. Use when the user wants to document an architectural decision, or uses /create-adr.
---

# Create ADR

Generate a properly numbered ADR file in `docs/adr/` following the repo's template.

## Invocation

- `/create-adr <description>` — generate ADR from provided context (one-shot)
- `/create-adr` — interactive mode, ask questions first
- Natural triggers: "let's document this decision", "we should add an ADR for this"

## Step 1: Gather Context

**If a description is provided**, extract the decision, context, and consequences from it. Proceed to Step 2.

**If no description is provided**, ask these questions one at a time:

1. "What decision are you documenting?" — the core choice made
2. "What's the context? What problem or constraint led to this?" — the why
3. "What alternatives were considered?" — helps flesh out consequences

Keep it to 2-3 questions max. Don't over-interview.

## Step 2: Determine Next Number

Read the `docs/adr/` directory and find the highest existing ADR number. The new ADR gets the next sequential number, zero-padded to 4 digits.

## Step 3: Check for Related ADRs

Scan existing ADR titles in `docs/adr/`. If any are thematically related to the new decision, note them for the user:

```
Related ADRs:
- ADR-0001: Why Preact over React (related: technology choice)
```

Only mention truly related ADRs. If none are related, skip this.

## Step 4: Determine Author

Check if the author's full name is already known from the conversation context (e.g. the user introduced themselves). If not, ask:

> "What is your first and last name for the Author(s) field?"

## Step 5: Generate the ADR

Create the file at `docs/adr/XXXX-slug-title.md` using the template at `docs/adr/template.md` as the single source of truth for structure. Read that file and fill in each section.

Set Status to "Accepted" and Date to today's date. (Merging to main is the acceptance mechanism — no separate status change needed.) For the Consequences section, split into "Easier" and "Harder" sub-headings with bullet points.

Guidelines:

- Title should be a concise statement of the decision (e.g., "Use Redis for session caching")
- Slug should be kebab-case, max ~5 words (e.g., `0003-redis-for-session-caching.md`)
- Status is always "Accepted" for new ADRs (merging to main confirms acceptance)
- Keep each section concise — aim for 3-8 bullet points in Consequences

## Step 6: Update the Index

Add the new ADR to the index table in `docs/adr/README.md`.

## Step 7: Confirm

Show the user:

- The file path created
- Related ADRs (if any)
