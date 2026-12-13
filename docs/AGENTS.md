# Documentation — agent guidance

Read the root [`AGENTS.md`](../AGENTS.md) first.

## Source hierarchy

1. `MASTER-SPEC.md` — product vision and scope.
2. `docs/architecture/` — shared technical contracts.
3. `docs/components/` — implementation contracts for foundational components.
4. `docs/modules/` — product capability specifications.
5. `docs/planning/` — roadmap and requirements traceability.
6. `docs/adr/` — decisions that change compatibility, privacy, performance, or boundaries.

When code and a specification disagree, do not silently rewrite the specification to match the
code. Decide which is correct, record the decision, and update both.

## Writing rules

- Use normative language deliberately: MUST, SHOULD, MAY, DEFERRED.
- Keep implementation status in `WORKLOG.md`, not in aspirational specifications.
- ADRs include context, decision, alternatives, consequences, affected requirements, and
  migration implications.
- Link relative paths so the generated adapters keep working.
- Update `docs/planning/requirements-traceability.md` when a requirement is implemented or
  intentionally deferred.

## Verification

```sh
pnpm exec prettier --check "docs/**/*.md" AGENTS.md
pnpm agents:check
```

Do not put secrets, private local paths, or unpublished user manuscript text in documentation.
