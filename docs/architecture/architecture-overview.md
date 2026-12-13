# Architecture Overview

## 1. Architectural posture

Use a local-first modular monolith. Keep the domain model and persistence in a Rust application core, with a React/TypeScript desktop UI. Modules communicate through explicit commands, queries, and events. Do not create network services between modules unless a concrete deployment or isolation requirement justifies them.

## 2. Proposed technology baseline

- Desktop host: Tauri 2.
- UI: React 19, TypeScript, Vite.
- Styling/components: Tailwind CSS and shadcn/ui, subject to accessibility review.
- Editor: Tiptap/ProseMirror with structured document representation.
- Core: Rust.
- Database: SQLite with foreign keys, migrations, transactions, and FTS5.
- Graph visualization: React Flow where appropriate.
- Custom visualization: D3, SVG, Canvas, and map library selected per need.
- Tests: Rust unit/integration tests, Vitest, Playwright.
- Package management/build: Node 22 and pnpm for frontend tooling; Cargo for Rust.

Technology selections are provisional until license, maintenance, platform support, bundle size, and performance are verified.

## 3. Layering

### Presentation layer

React workspaces, editor surfaces, panels, forms, visualization canvases, and accessible controls. The UI may hold transient presentation state but must not own business rules or write directly to project files/SQLite.

### Application layer

Use-case orchestration: commands, queries, workflows, job scheduling, permission checks, and event publication.

### Domain layer

Project, manuscript, narrative, temporal, world, style, creative, visual, and publication concepts. Domain logic should be testable without a UI or model provider.

### Infrastructure layer

SQLite repositories, filesystem access, import/export adapters, model runtimes, provider adapters, indexing, image processing, and platform integration.

## 4. Command/query/event contract

Use explicit typed contracts. Example categories:

- Commands: create project, update document, confirm fact, reject inference, add relationship, approve visual asset, export book.
- Queries: search manuscript, retrieve character dossier, inspect timeline, assemble scene context, list publication assets.
- Events: document revision committed, entity created, fact verified, event changed, asset approved, export completed.

Events are internal application events, not necessarily a distributed event-sourcing architecture. Persist an audit/history record where user recovery, provenance, or reproducibility requires it.

## 5. Module boundaries

Each module owns its use cases and domain rules. Shared concepts belong in shared domain packages, not copied into each module. Cross-module references should use stable IDs and typed interfaces.

The Narrative Intelligence Engine is a shared knowledge service, but must not become an unstructured dumping ground. Story Meaning, Character, World State, Temporal/Plot, Creative, and Prose systems consume shared narrative evidence and add specialized interpretations.

## 6. Background jobs

Long-running tasks include import conversion, NLP extraction, embedding, indexing, large-scale analysis, image generation, image retrieval, and publication export.

Jobs should:

- Have stable IDs and explicit states.
- Report progress where meaningful.
- Support cancellation.
- Record inputs and configuration.
- Be safe to retry or explicitly marked non-repeatable.
- Avoid blocking the editor.
- Preserve partial results only when their status is clear.
- Be resumable where feasible.

## 7. Persistence

SQLite is authoritative for structured project metadata and narrative records. Manuscript documents and binary assets live in project-managed files. The exact split between document files and database storage must be benchmarked, but the system must provide atomic save semantics and recovery.

Recommended project structure (illustrative, not a fixed public contract):

```text
MyNovel/
  project.json
  database.sqlite
  documents/
    chapters/
    notes/
    snapshots/
  assets/
    images/
    maps/
    diagrams/
    research/
  exports/
  backups/
```

Never infer identity from filenames. Use stable IDs and metadata.

## 8. Indexing and search

- SQLite FTS5 for lexical search.
- Semantic embeddings are optional and replaceable.
- Vector indexes are derived caches and rebuildable.
- Search must work without generative AI.
- Hybrid retrieval may combine lexical, semantic, entity, timeline, and graph-based retrieval.
- Retrieval results must retain source references and revision identity.

## 9. Model/provider abstraction

Do not couple product logic to Ollama, llama.cpp, a single model family, or a hosted API. Define capability-based interfaces for text generation, embeddings, reranking, extraction/classification, image generation, and research/search.

The registry should describe capabilities, context limits, hardware requirements, licensing notes, availability, and user configuration. Do not assume a model is commercially usable because weights are downloadable.

## 10. Performance targets to establish

Initial targets must be measured and refined on supported reference hardware:

- Editor typing and cursor operations remain responsive on a 130k-word project.
- Autosave commits without perceptible typing stalls.
- Chapter navigation does not load the entire manuscript.
- Lexical search is responsive on large projects.
- Background extraction does not monopolize the UI thread.
- A failed model process does not compromise editing or project integrity.

Record benchmarks in CI where practical and on representative desktop hardware.
