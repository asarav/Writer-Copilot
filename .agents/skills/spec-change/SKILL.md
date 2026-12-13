---
name: spec-change
description: Change product or architecture specifications, ADRs, roadmap, or requirements traceability without letting code and docs drift.
---

# Spec change

Use when a request changes scope, a data contract, a privacy boundary, a module boundary, or a
deferred capability. Use it before implementing the change, not after.

## Read first

- Root [`AGENTS.md`](../../../AGENTS.md).
- [`docs/AGENTS.md`](../../../docs/AGENTS.md).
- [`docs/adr/README.md`](../../../docs/adr/README.md).
- The affected component spec and the relevant rows in
  [`docs/planning/requirements-traceability.md`](../../../docs/planning/requirements-traceability.md).

## Steps

1. State the decision in one paragraph: context, pressure, and what changes.
2. Decide whether this is a new ADR, a superseding ADR, or a clarification. Material changes to
   persistence, privacy, identifiers, IPC, model providers, or module boundaries need an ADR.
3. Write the ADR first. Include context, decision, alternatives, consequences, affected
   requirements, and migration implications.
4. Update the component spec. Keep normative language precise and mark future work `DEFERRED`.
5. Update the requirements traceability row: requirement, implementation status, verification.
6. If implementation is part of the task, follow the code workflow and link the ADR from the
   worklog. Otherwise stop after the documentation change and say what remains.

## Guardrails

- Do not rewrite history to make current code look correct. If the code is wrong, say so.
- Do not mark a capability implemented because a UI shell exists. Trace it to tested behavior.
- Do not invent product certainty where the specification records an open decision.
- Keep one canonical document per concept; link instead of duplicating.

## Verify

```sh
pnpm exec prettier --check "docs/**/*.md" AGENTS.md
pnpm agents:check
```

Read the rendered Markdown links. Check that any file path mentioned still exists.
