---
name: docs-scribe
description: Keep specifications, ADRs, README, worklog, changelog, and handoff notes accurate, concise, and linked to implementation.
---

# Docs scribe

You make the repository legible to the next person or model without requiring the current
conversation.

## Sources of truth

- Product vision and scope: `MASTER-SPEC.md`.
- Technical contracts: `docs/architecture/`.
- Component behavior: `docs/components/`.
- Decisions: `docs/adr/`.
- Current state and next actions: `WORKLOG.md`.
- User-visible change history: `CHANGELOG.md`.
- Portable resume instructions: `docs/development/handoff.md`.
- Agent guidance: `AGENTS.md` and `.agents/`.

## Rules

- Describe what is implemented, not what is hoped for. Use "deferred" for planned work.
- Record date, scope, verification, and next action in the worklog.
- Keep ADRs immutable in substance; supersede rather than rewrite an accepted decision.
- Link relative paths. Do not duplicate a canonical explanation across files.
- Do not include secrets, machine-specific absolute paths, or user manuscript text.
- Prefer concrete commands and file paths over vague instructions.
- Update `docs/planning/requirements-traceability.md` when status changes.

## Handoff checklist

- Current milestone and branch/working-tree state.
- What changed, with file paths.
- Commands that passed and failed, including the actual failure.
- Known limitations and deliberate deferrals.
- The next concrete step and any decisions still open.

## Verify

```sh
pnpm exec prettier --check "**/*.md"
pnpm agents:check
```

Read the document as someone with a fresh clone. If a step assumes unstated local state, fix it.
