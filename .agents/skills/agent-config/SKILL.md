---
name: agent-config
description: Change AGENTS.md, canonical skills or roles, and regenerate and validate adapters for OpenCode, Freebuff, GitHub Copilot, Cursor, Cline, and Kilo Code.
---

# Agent configuration

Use when adding guidance, a skill, a role, or changing the cross-tool adapters.

## Canonical sources

- [`AGENTS.md`](../../../AGENTS.md) — root guidance.
- Nested `AGENTS.md` files in `crates/coauthor-core`, `apps/desktop`, `apps/desktop/src-tauri`,
  `packages/contracts`, `docs`, and `scripts`.
- `.agents/skills/<name>/SKILL.md` — task instructions with YAML frontmatter (`name`,
  `description`).
- `.agents/roles/<name>.md` — role instructions with YAML frontmatter (`name`, `description`).
- `scripts/agents/lib.mjs` — generator and validator.

Generated outputs are committed but must never be edited:

- `.github/copilot-instructions.md`
- `.github/skills/**`, `.github/agents/**`, `.github/instructions/**`
- `.cline/skills/**`
- `.cursor/agents/**`
- `.kilo/agents/**`
- `.opencode/agents/**`

Freebuff reads `AGENTS.md` and `.agents/skills` directly; no mirror is generated.

## Steps

1. Edit the canonical file. Keep frontmatter descriptions one line, specific, and under 1024
   characters. Skill directory name must equal the frontmatter `name`.
2. Use relative links that resolve from the canonical file's directory.
3. Run `pnpm agents:sync`.
4. Run `pnpm agents:check`; fix every stale/missing/link problem in the canonical source rather
   than editing generated output.
5. If the generator changed, update its unit expectations and this skill.
6. Record the change in `WORKLOG.md`.

## Tool notes

- OpenCode reads root/nested `AGENTS.md` (including from `.agents/skills`), and generated subagent
  roles in `.opencode/agents/`.
- GitHub Copilot reads `.github/copilot-instructions.md`, skill mirrors, path-scoped
  instructions, and `*.agent.md` role files.
- Cursor reads `AGENTS.md`, `.agents/skills`, and `.cursor/agents/`.
- Cline reads `AGENTS.md` and the `.cline/skills` mirror.
- Kilo Code reads `AGENTS.md`, `.agents/skills`, and `.kilo/agents/`.
- Freebuff reads `AGENTS.md` and `.agents/skills`.

## Verify

```sh
pnpm agents:sync
pnpm agents:check
pnpm exec prettier --check "AGENTS.md" ".agents/**/*.md" "**/AGENTS.md"
```

Do not hand-edit generated files. Do not create a tool-specific source of truth.
