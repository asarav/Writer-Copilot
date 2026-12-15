# Character Intelligence Specification

## 1. Purpose

Model characters as evolving individuals with personality, goals, values, fears, habits, speech patterns, relationships, knowledge, and time-dependent psychological and physical states.

## 2. Character profile

### Identity

Names, aliases, titles, pronouns where authored, affiliations, lineage, first appearance, identity uncertainty, and source evidence.

### Foundational personality

Temperament, disposition, strengths, weaknesses, tendencies, contradictions, and enduring traits. Avoid treating personality taxonomies as definitive diagnoses.

### Values and worldview

Beliefs, ideals, prejudices, moral boundaries, philosophies, assumptions, and changes in belief.

### Motivation

Goals, desires, needs, fears, ambitions, incentives, internal conflicts, and competing motivations.

### Behavioral fingerprint

Observed patterns in response to:

- insults and threats
- stress and danger
- authority and status
- intimacy and affection
- failure and shame
- uncertainty
- betrayal
- conflict and disagreement

### Speech profile

Vocabulary, cadence, syntax, formality, humor, metaphors, verbal tics, preferred forms of address, and context-dependent speech variation.

### Physical expression

Gestures, posture, expressions, movement, habitual actions, and nonverbal emotional expression.

### Social behavior

How the character treats different people based on relationship, status, familiarity, ideology, and current emotional state.

## 3. Character state over time

Keep distinct:

- enduring personality
- current beliefs
- temporary emotional state
- physical condition
- knowledge and misconceptions
- current goals
- social position
- relationship state

State changes should be linked to events, decisions, and evidence. Preserve regression, stagnation, cyclical development, and deliberate refusal to change.

## 4. Character arcs

Represent initial state, formative history, inciting experiences, turning points, decisions, consequences, changed beliefs, unresolved tensions, and ending state. Support multiple, conflicting, incomplete, or reversed arcs.

## 5. Relationship models

Relationships are independent, time-varying entities/edges with:

- type and direction
- trust, affection, loyalty, resentment, fear, respect, dependence, or other qualitative dimensions
- shared history
- turning points
- current state
- evidence and valid time

Avoid reducing complex relationships to a single numeric score.

## 6. Character consistency analysis

Evaluate behavior against:

- personality and established patterns
- current emotional state
- knowledge at that point
- motivations and goals
- relationship context
- cultural background
- pressure and stakes
- character development to date

A deviation is not automatically an error. It may be growth, deception, stress, regression, or deliberate change.

## 7. Dialogue and voice analysis

Compare dialogue with the character's established speech profile and current context. Identify suspiciously similar voices across characters. Support intentional code-switching, disguise, imitation, and changes over time.

## 8. Acceptance criteria

- Profiles distinguish enduring traits from temporary states.
- Speech and behavior patterns cite examples.
- Relationship state can change over time.
- Character knowledge is time- and frame-aware.
- Analysis explains apparent inconsistencies and allows author confirmation or dismissal.

## 9. Phase 4.2 implementation status

Phase 4.2 delivers author-entered character knowledge and reader reveal boundaries in
`domain/knowledge.rs`, `dto/knowledge.rs`, and `application/character_knowledge.rs`.

Delivered:

- knowledge records with active character knower, claim, normalized claim, stance, accuracy,
  required active frame, optional active timeline and event, time and validity labels, review,
  archive, and shared evidence;
- deterministic conflicts that stay visible and reviewable, with no automatic resolution;
- reader reveals anchored to committed blocks with snapshot excerpts, fail-closed staleness, and
  explicit re-anchoring only through edit;
- exact normalized-claim matching between reader reveals and character knowledge as a visible
  author aid, with no semantic matching or spoiler scoring;
- **Knowledge and beliefs** in the Entities drawer for character entities and **Reveals** in the
  Project dialog, with keyboard focus, inline errors, and the supported small desktop window.

Not delivered: character arcs, model inference, automatic knowledge propagation, semantic claim
matching, spoiler scoring, narrator and author availability layers, knowledge graphs, and derived
behavior or speech.
