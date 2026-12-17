---
name: create-adr
description: Create a new Déjà Vu Architecture Decision Record in doc/adr, or align and shorten existing ones to the project template. Use when a decision about architecture, data boundaries, scoring or report evidence should be recorded.
---

# Create or align an ADR

ADRs live in [`doc/adr/`](../../../doc/adr). The [template](../../../doc/adr/template.md) defines the structure and the [index](../../../doc/adr/README.md) groups decisions by area.

## What belongs in an ADR

An ADR records **one decision**, why it was made and what it costs. A reader should understand it in about two minutes.

- Keep: the choice, the constraint that forced it, thresholds and rules that define behavior, rejected alternatives worth remembering, known limits.
- Leave out: step-by-step code walkthroughs, UI copy, experiment logs, release numbers and rules already owned by another ADR. Link to code, tests, [plans](../../../doc/plan) or the governing ADR instead.
- State each rule once. If two ADRs need the same threshold, one owns it and the other links to its heading.
- Aim for 150–500 words. A scoring ADR may reach about 1,000 when tables and formulas carry the rules. Past that, split the decision or move detail out.
- Keep a worked example only when it exposes a trade-off, and link the test that encodes it.

## Create a new ADR

1. **Gather context.** Use the request and conversation. If the decision, its reason or the alternatives are unclear, ask one question at a time, at most three. Check relevant code and existing ADRs before asking.
2. **Number it.** Take the highest number in `doc/adr/` plus one, zero-padded to four digits. Use a kebab-case slug of up to five words.
3. **Find related ADRs.** Link only those that the new decision extends, constrains or supersedes. If it replaces a rule, update the older ADR to point to the new one instead of keeping two versions.
4. **Fill the template.**
   - Title states the decision, for example “Compare HRV against a fixed prior average”.
   - Author is Filip Koniuszewski unless the owner says otherwise. Date is today.
   - Status is one of `Accepted`, `Provisional` (thresholds still evaluated on device), `Planned` (not implemented) or `Superseded by ADR NNNN`.
   - The Decision quote is one sentence and matches the index row.
   - Context: two to four sentences on the problem and constraints.
   - Decision: rules as short paragraphs, bullets or tables. Use subsections only when they aid scanning.
   - Consequences: two to six bullets in total under Easier and Harder. Do not repeat the Decision.
5. **Update the index.** Add one row to the relevant table in `doc/adr/README.md` with the same key point as the Decision quote.
6. **Update linked docs** when data paths change: [Mermaid flows](../../../doc/product/mvp-diagram.md) and the [handoff](../../../doc/agent/current-state.md).

## Align an existing ADR

1. Read the ADR, the ADRs it links to and the code it names. Confirm what is still current.
2. Remove repetition within the record and rules owned by another ADR. Replace them with a link.
3. Keep trial results in `doc/experiments/`, research in `doc/research/` and future work in `doc/plan/`. Leave version history in Git. Keep the conclusion and a link.
4. Preserve every behavioral rule, threshold and limitation unless the owner confirms it changed. Preserve headings that other documents link to, or update those links. Check with `grep -rn "<file>#" doc README.md .agents`.
5. Keep the original date and author. Map an old status to the allowed values. Change its meaning only when the decision itself changed.

## Finish

Run `git diff --check`. Report in Polish: the files changed, related ADRs and any rule you were unsure about.
