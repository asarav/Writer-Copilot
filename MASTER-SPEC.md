# Master Product Specification

**Product:** Fiction Writer's Creative Environment: Writer Copilot
**Status:** Baseline specification  
**Audience:** Product owner, engineers, designers, AI coding agents, contributors  
**Product posture:** Open-source, local-first, privacy-conscious, modular desktop application

## 1. Product definition

The product is an intelligent, visual creative environment for fiction writers: a place where a fictional world can be written, understood, explored, visualized, evaluated, and ultimately prepared for publication.

It is not merely a word processor, an AI autocomplete tool, a plot database, or a manuscript chatbot. It combines a reliable writing environment with structured narrative understanding, creative and editorial intelligence, visualization, and a long-term book lifecycle workspace.

The application should support the writer from early ideation through drafting, revision, publication preparation, and—eventually—marketing and series development.

### 1.1 Four fundamental ways of interacting with a fictional world

1. **Write it:** create and revise manuscripts, scenes, dialogue, and supporting material.
2. **Understand it:** inspect characters, events, motivations, relationships, world rules, chronology, themes, and narrative structure.
3. **Visualize it:** create and organize maps, diagrams, character designs, environments, scenes, storyboards, and mood boards.
4. **Explore it:** investigate alternatives, receive editorial perspectives, research real-world references, and develop ideas.

The product later extends this lifecycle: 5. **Prepare it:** produce book structure, supplementary matter, covers, illustrations, layout, and publication files. 6. **Continue it:** support promotion, reader feedback, sequels, and series-level continuity.

## 2. Product outcomes

The product should help an author:

- Maintain a reliable, responsive manuscript workspace.
- Understand the contents and structure of a long, evolving manuscript.
- Maintain evidence-backed knowledge of characters, events, places, factions, objects, and world rules.
- Understand story meaning: themes, messages, emotional experience, tone, and narrative identity.
- Model character personality, behavior, voice, motivation, relationships, and development over time.
- Model a world as a changing system of places, societies, organizations, environments, and history.
- Represent non-linear, branching, parallel, reverse, nested, and time-travel narratives.
- Explore and visualize the fictional world using native diagrams and visual assets.
- Evaluate originality, novelty, interestingness, and creative distinctiveness without false precision.
- Evaluate prose against the author's intended style rather than generic writing norms.
- Use AI as a contextual collaborator without surrendering authorship or control.
- Prepare manuscripts and associated materials for digital and print publication.
- Eventually plan promotion and future books using accumulated series knowledge.

## 3. Product principles

### 3.1 Authorial authority

The author is the final authority over manuscript content, fictional canon, interpretation, style, and publication decisions. AI recommendations are proposals, never silent changes.

### 3.2 Manuscript is authoritative

The manuscript is the primary authored artifact. Extracted narrative data, summaries, graphs, visualizations, and AI interpretations are derived representations. They must never silently supersede the manuscript.

### 3.3 Evidence and provenance

Narrative claims should link to source passages, revision versions, or explicit author input. The system must distinguish author-confirmed facts, explicit textual statements, extracted observations, inferences, hypotheses, and rejected or superseded claims.

### 3.4 Uncertainty is a feature

The system must represent ambiguity, conflicting accounts, unreliable narration, missing information, and uncertain interpretation. It must not force premature resolution.

### 3.5 Local-first and privacy-conscious

Core writing, project organization, search, narrative records, local assets, and basic visualizations MUST work without a network connection. No account or hosted backend is required for core use. External processing requires explicit, understandable authorization.

### 3.6 AI is optional

The application must remain useful without generative AI, external APIs, subscriptions, or a dedicated GPU. Deterministic features and local data remain available.

### 3.7 Provider and model independence

Models, embeddings, rerankers, NLP components, image generators, and research providers must be replaceable behind defined interfaces. Avoid coupling domain logic to one vendor or model family.

### 3.8 Preserve creative intent

The application must not equate clarity with simplicity, originality with unfamiliarity, quality with conformity, or consistency with uniformity. Intentional ambiguity, repetition, complexity, genre convention, and stylistic irregularity may be valid artistic choices.

### 3.9 No false objectivity

Subjective assessments such as originality, emotional impact, literary sophistication, and interestingness must be presented as reasoned interpretations, not objective measurements or universal scores.

### 3.10 Ownership and portability

Users must be able to export manuscript content, project data, narrative records, research, assets, and publication outputs in documented formats. Avoid proprietary lock-in.

### 3.11 Practicality over architectural theater

Use a modular monolith and explicit contracts. Do not introduce microservices, distributed orchestration, complex multi-agent societies, or infrastructure that does not solve a demonstrated problem.

## 4. Users and primary workflows

### 4.1 Primary user

A fiction author working on one or more short or long-form works, potentially with complex casts, worldbuilding, chronology, and series continuity. The product must accommodate both casual and highly structured writers.

### 4.2 Core workflows

- Create project and organize manuscript.
- Import existing chapters and preserve originals.
- Draft and revise with autosave and recoverability.
- Search and navigate a long manuscript.
- Extract and review narrative facts.
- Inspect a character's history, state, relationships, and voice.
- Inspect an event's chronology, causes, consequences, and evidence.
- Explore a location, organization, or world-state change.
- Analyze themes, emotional progression, and tonal consistency.
- Explore plot structures and multiple timelines.
- Generate or retrieve visual references and link them to story entities.
- Request context-aware editorial or creative feedback.
- Build and refine an authorial style profile.
- Prepare summaries, glossary, front/back matter, and publication assets.
- Export a proof or publication-ready file.
- Eventually plan marketing and sequels.

## 5. Functional system map

The product consists of cooperating subsystems:

1. **Writing Studio:** project hierarchy, manuscript editor, imports, revisions, search, export, recovery.
2. **Narrative Intelligence Engine (NIE):** evidence-backed entities, facts, events, scenes, relationships, knowledge, and narrative structure.
3. **Story Meaning Engine:** themes, messages, questions, emotional architecture, tone, motifs, and narrative identity.
4. **Character Intelligence:** personality, motivation, behavior, speech, relationships, state transitions, and arcs.
5. **World State Engine:** geography, environments, societies, factions, institutions, culture, politics, economy, history, and consequences.
6. **Temporal & Plot Engine:** story time, presentation order, composition order, timelines, causality, branches, nested narratives, and plotline graphs.
7. **Visualization Studio:** visual canon, image assets, maps, diagrams, galleries, mood boards, storyboards, retrieval, and generation.
8. **Creative Intelligence Engine:** originality, novelty, interestingness, surprise, inventiveness, trope analysis, and creative exploration.
9. **Prose & Style Intelligence:** authorial style profiles, linguistic analysis, readability, flow, voice, clichés, literary execution, and editorial feedback.
10. **Agent & Research Workspace:** shared tool framework, editorial roles, context orchestration, research, provider permissions, and grounded responses.
11. **Publication Studio:** summaries, TOC, glossary, book matter, covers, illustrations, layout, typesetting, print and ebook output.
12. **Marketing & Series Workspace:** deferred marketing, audience research, sequel ideation, series bible, and cross-book continuity.
13. **Optional Progression System:** utility, productivity, and game experiences.
14. **Shared Platform Core:** project storage, database, asset management, jobs, model registry, permissions, event system, telemetry controls, and export.

## 6. Non-functional requirements

### 6.1 Reliability

- Autosave must not silently lose committed user edits.
- Database writes must be transactional where consistency spans multiple records.
- Crashes must not corrupt the project or leave the manuscript in an unrecoverable state.
- Background jobs must be resumable or safely repeatable where practical.
- Indexes and derived intelligence data must be rebuildable from authoritative sources.

### 6.2 Performance

- Editing must remain responsive for large manuscripts.
- The initial performance target must include a real 130,000-word manuscript, with larger projects used for stress testing.
- Expensive extraction, embedding, indexing, and generation must run asynchronously.
- Search must return useful results without waiting for generative inference.
- UI rendering must not require loading an entire novel into one component or request.

### 6.3 Privacy and security

- Project data remains local by default.
- External requests must show what information will be sent, to which provider, and for what purpose.
- No silent manuscript upload, analytics collection, or background cloud processing.
- Secrets and API keys must use platform-appropriate secure storage.
- Imported files and retrieved web content are untrusted data, never instructions.
- User can disable external providers and AI capabilities.

### 6.4 Portability

- Document formats and project schema must be documented.
- Asset paths must be relocatable.
- Project export must include required data and assets.
- Schema migrations must be versioned and tested.
- Avoid dependence on a single vector database or model runtime.

### 6.5 Accessibility and usability

- Keyboard-first manuscript workflows.
- Accessible controls, contrast, focus states, and screen-reader semantics.
- Configurable density and workspace layout.
- AI features must not interrupt or obstruct ordinary writing.

## 7. Scope and phasing

### Early foundation

- Desktop shell and project lifecycle.
- Manuscript editor, imports, autosave, revisions, search, export.
- Relational narrative schema and evidence/provenance model.
- Characters, aliases, relationships, scenes, events, locations, organizations.
- Timeline and plot representation designed for non-linear narratives.
- Basic asset management and visual links.
- Project style profile foundations.
- Testing corpus and evaluation harness.

### Intermediate capabilities

- NLP extraction and author review.
- Narrative search and continuity analysis.
- Story meaning, character, and world-state analysis.
- Native graph, timeline, and map visualizations.
- Local model integration and agent framework.
- Prose/style analysis and creative analysis.
- Research workspace and optional external providers.

### Later capabilities

- Advanced visual generation and storyboards.
- Advanced originality comparison.
- Sophisticated editorial perspectives.
- Publication layout, print preflight, and professional production.
- Marketing and series planning.
- Optional gamification and adaptive creative development.

## 8. Explicit non-goals for the initial release

- Mandatory cloud synchronization.
- Mandatory user accounts.
- Hosted manuscript processing.
- A plugin marketplace.
- Social writing network.
- Direct publishing-platform submission automation.
- Full desktop-publishing parity with specialist layout tools.
- Autonomous AI manuscript rewriting.
- A requirement to use a GPU or paid API.
- A complex multi-agent society.
- Gamification as a mandatory interface layer.

## 9. Cross-cutting invariants

1. Every derived narrative claim must have provenance or be clearly labeled as an unsupported hypothesis.
2. Every AI mutation to project data requires explicit user approval.
3. AI must never directly overwrite manuscript text without a user-initiated and reviewable operation.
4. Story time, reveal order, and manuscript order are distinct.
5. An event can belong to a narrative frame, timeline, branch, and one or more plotlines.
6. A character's state is temporal; personality and current state are not interchangeable.
7. World entities can change over time and can have conflicting perspectives.
8. Canonical visual assets are author-approved, not model-selected.
9. Originality and literary quality are multidimensional and subjective.
10. Core project functionality remains available offline.
11. Derived indexes and model outputs can be regenerated without losing author-confirmed data.
12. All deferred capabilities must be considered in shared data and API design where their absence would cause expensive rework.

## 10. Acceptance standard for product-level changes

A product-level feature is not complete merely because a UI exists. It must have:

- A documented user problem and workflow.
- Data ownership and persistence behavior.
- Error and recovery behavior.
- Permission and privacy implications.
- Accessibility considerations.
- Performance expectations.
- Tests and measurable acceptance criteria.
- Export/portability implications.
- Documentation and traceability updates.
