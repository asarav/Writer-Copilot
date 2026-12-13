# Writer Copilot: The Fiction Writer's Creative Environment

A local-first, open-source creative environment for fiction writers. The product supports the complete creative lifecycle: developing an idea, writing and revising a manuscript, understanding and visualizing a fictional world, evaluating creative and literary execution, preparing a book for publication, and eventually supporting marketing and series development.

## Documentation map

- [`MASTER-SPEC.md`](MASTER-SPEC.md): authoritative product vision, principles, scope, requirements, and system boundaries.
- [`docs/architecture/architecture-overview.md`](docs/architecture/architecture-overview.md): technical architecture and subsystem boundaries.
- [`docs/architecture/data-model.md`](docs/architecture/data-model.md): shared domain model, identity, time, provenance, and persistence principles.
- [`docs/architecture/intelligence-and-agents.md`](docs/architecture/intelligence-and-agents.md): intelligence layers, context assembly, agent contracts, permissions, and model strategy.
- [`docs/architecture/visual-assets-and-provenance.md`](docs/architecture/visual-assets-and-provenance.md): asset storage, image provenance, visual canon, and generation providers.
- [`docs/modules/writing-studio.md`](docs/modules/writing-studio.md): manuscript editing, project organization, imports, revisions, and exports.
- [`docs/modules/narrative-intelligence.md`](docs/modules/narrative-intelligence.md): evidence-backed narrative representation.
- [`docs/modules/story-meaning.md`](docs/modules/story-meaning.md): themes, message, emotional architecture, tone, and narrative identity.
- [`docs/modules/character-intelligence.md`](docs/modules/character-intelligence.md): personality, behavior, voice, relationships, and character change.
- [`docs/modules/world-state.md`](docs/modules/world-state.md): dynamic settings, societies, organizations, and world consequences.
- [`docs/modules/temporal-and-plot.md`](docs/modules/temporal-and-plot.md): chronology, causal graphs, branches, nested stories, and non-linear narratives.
- [`docs/modules/visualization-studio.md`](docs/modules/visualization-studio.md): maps, diagrams, visual canon, mood boards, and image workflows.
- [`docs/modules/creative-intelligence.md`](docs/modules/creative-intelligence.md): originality, novelty, interestingness, surprise, and creative exploration.
- [`docs/modules/prose-and-style.md`](docs/modules/prose-and-style.md): authorial style profiles, language analysis, flow, voice, and editorial feedback.
- [`docs/modules/agent-and-research-workspace.md`](docs/modules/agent-and-research-workspace.md): shared agent framework, editorial roles, research, and external providers.
- [`docs/modules/publication-studio.md`](docs/modules/publication-studio.md): book matter, summaries, covers, illustrations, typesetting, print, and ebook production.
- [`docs/modules/marketing-and-series.md`](docs/modules/marketing-and-series.md): deferred marketing, sequel ideation, and multi-book continuity.
- [`docs/modules/gamification.md`](docs/modules/gamification.md): optional productivity and game experiences.
- [`docs/architecture/evaluation-and-quality.md`](docs/architecture/evaluation-and-quality.md): narrative, literary, creative, and software quality benchmarks.
- [`docs/planning/roadmap-and-phasing.md`](docs/planning/roadmap-and-phasing.md): staged implementation and dependency-aware delivery.
- [`docs/planning/requirements-traceability.md`](docs/planning/requirements-traceability.md): requirement IDs and verification expectations.
- [`docs/adr/README.md`](docs/adr/README.md): architecture decision record process and initial decisions to formalize.

- [`docs/components/`](docs/components/): detailed contracts for foundational components including project lifecycle, editor persistence, provenance, entity resolution, temporal graphs, world transitions, agent permissions, style profiles, visual assets, and publication export.

## How to use these specifications

1. Read the master specification before changing product scope.
2. Read the relevant module specification before implementing a feature.
3. Read the architecture and data-model documents before changing shared contracts.
4. Record consequential architectural decisions as ADRs.
5. Update requirement traceability and acceptance criteria when a requirement changes.
6. Treat deferred capabilities as planned requirements, not permission to build incompatible foundations.

## Status and maturity

This is a product/architecture baseline, not a claim that every implementation detail has been settled. Where a choice remains open, the specification labels it as an open decision rather than inventing certainty. Model choices, licenses, provider APIs, print standards, and platform-specific constraints must be verified during implementation.

## Normative language

- **MUST**: required for correctness, safety, or product identity.
- **SHOULD**: strongly recommended; deviations require a reason.
- **MAY**: optional capability.
- **DEFERRED**: part of the long-term product vision but not an early-release commitment.
