# Evaluation, Testing, and Quality Framework

## 1. Purpose

Measure whether the application reliably understands narratives, produces useful creative/editorial feedback, preserves user data, and performs acceptably. Fluent output is not proof of correctness.

## 2. Narrative benchmark corpus

Create manually annotated short and long-form test works:

- simple linear story
- mystery with concealed information
- unreliable narrator
- multiple POV
- large cast and aliases
- nonlinear flashbacks
- parallel timelines
- branching events
- nested narratives
- intentional contradictions and misdirection
- long-form intersecting plotlines
- time travel and causal loops
- evolving world-state consequences

Use public-domain works where licensing permits and purpose-written synthetic stories. Annotation must identify source evidence and ambiguity.

## 3. Evaluation layers

1. Extraction accuracy: entities, events, relationships, scenes.
2. Entity resolution: aliases and ambiguous references.
3. Retrieval: evidence relevance and source accuracy.
4. Temporal reasoning: chronology and reveal order.
5. Causal reasoning: justified versus inferred causality.
6. Knowledge tracking: character/reader knowledge.
7. Narrative reasoning: conclusions supported by evidence.
8. Editorial usefulness: specific, meaningful, actionable feedback.
9. False-positive resistance: intentional ambiguity and stylistic choices.
10. Creative evaluation: useful distinctions without false certainty.
11. Prose evaluation: alignment with author style and preservation of intentional variation.

## 4. Literary benchmark

Include:

- familiar premise, excellent execution
- unusual premise, weak execution
- trope subversion
- intentional cliché
- effective cliché
- dense effective prose
- dense confusing prose
- accessible sophisticated prose
- simple evocative prose
- multiple authorial voices
- character-specific dialogue
- intentional repetition
- distinctive imagery
- weak emotional setup
- effective emotional payoff

Preserve disagreement among human annotators. Do not force subjective judgments into a single ground truth.

## 5. Regression suite

Every change to extraction, embeddings, reranking, prompts, model selection, or context assembly should run against relevant benchmark cases. Record model/version/configuration and compare regressions.

## 6. Software quality

- Rust unit and integration tests
- frontend unit tests
- Playwright end-to-end tests
- migration tests
- import/export round-trip tests
- crash recovery tests
- large-manuscript performance tests
- provider failure tests
- permission/privacy tests
- accessibility checks

## 7. Acceptance criteria

A feature is not accepted solely because a demo looks plausible. Define measurable expected behavior, known limitations, false-positive tolerance, and regression coverage.
