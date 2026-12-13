# Scripts — agent guidance

Read the root [`AGENTS.md`](../AGENTS.md) first.

Scripts are Node ESM and must run on Windows, macOS, and Ubuntu without extra dependencies.

- `scripts/contracts/generate.mjs` — exports ts-rs bindings, rewrites the contract barrel, and
  supports `--check` without writing.
- `scripts/agents/sync.mjs` — generates tool-specific agent adapters.
- `scripts/agents/validate.mjs` — validates frontmatter, links, and adapter freshness.
- `scripts/fixtures/generate-manuscript.mjs` — deterministic large-manuscript corpus.

Rules:

- Use `node:` imports, `fileURLToPath(import.meta.url)`, and repository-relative paths derived
  from the script location, never `process.cwd()` alone.
- Prefer deterministic output (sorted keys/files, seeded PRNG) so `--check` is meaningful.
- Never delete outside the script's managed directories.
- Print actionable errors and exit nonzero on failure.
- `pnpm check` runs agent validation; keep it fast and dependency-free.
