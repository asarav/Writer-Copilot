# Prose and Style Intelligence Specification

## 1. Purpose

Help authors understand and improve language, flow, readability, voice, sophistication, clarity, imagery, and stylistic execution in accordance with their own goals.

This is not merely a grammar checker and must not normalize all writing toward generic AI prose.

## 2. Authorial Style Profile

Each project supports an editable profile containing:

- desired complexity and accessibility
- vocabulary preferences
- sentence rhythm and variation
- descriptive density
- imagery and metaphor preferences
- dialogue preferences
- exposition preferences
- emotional expression preferences
- narrative voice and tone
- positive and negative examples
- explicit rules and exceptions
- style evolution over the manuscript

Support authorial voice, narrator voice, POV-specific styles, and individual character speech profiles separately.

**Phase 2.6 foundation:** the Project dialog has a **Style profile** tab. It saves one local profile
per project with audience, genres, point of view, tense, narrative distance, voice notes, style
preferences, an avoid list, and content boundaries. This is author intent only. It does not analyze
prose, produce a score, or call a model. Narrator, POV, and character voice layers remain later
work. See [ADR 0018](../adr/0018-project-style-profile.md).

## 3. Linguistic analysis

Deterministic and NLP analysis may include:

- sentence and paragraph length
- vocabulary repetition
- phrase frequency
- lexical diversity signals
- sentence structure and variation
- dialogue-to-narration proportions
- readability signals
- repeated transitions and rhetorical patterns
- possible grammatical and referential ambiguity

These signals are not literary quality scores.

## 4. Literary and stylistic evaluation

Evaluate:

- precision and specificity
- imagery and sensory detail
- metaphor and figurative language
- rhythm and cadence
- subtext
- emotional resonance
- clarity and intentional ambiguity
- paragraph and scene flow
- tonal fit
- voice consistency
- stylistic distinctiveness

## 5. Cliché and generic-language detection

Distinguish:

- linguistic cliché
- descriptive cliché
- narrative cliché
- character cliché
- emotional cliché
- structural cliché
- formulaic or generic AI-like patterns

A familiar phrase may be intentional, culturally appropriate, character-specific, or effective. Flag candidates with context and explanation, not automatic correction.

## 6. Complexity and accessibility

Do not equate difficulty with poor writing or simplicity with weakness. Distinguish effective literary complexity from accidental opacity, and accessible sophistication from simplistic prose.

## 7. Multi-level evaluation

Support sentence, paragraph, scene, chapter, and manuscript-level analysis. Flow and voice cannot be judged solely from isolated sentences.

## 8. Editorial feedback

For each observation:

- identify the relevant passage
- explain the effect on the reader
- compare with authorial goals
- state confidence/uncertainty
- offer optional revision directions
- preserve original text
- allow accept, reject, dismiss, or mark intentional

Do not rewrite automatically. A suggestion must not be committed without user action.

## 9. Editorial perspectives

Provide distinct rubrics for:

- stylist
- literary critic
- copy editor
- skeptical reader
- genre reader

These are analytical lenses, not claims that the system simulates real human readers.

## 10. Acceptance criteria

- The project style profile influences feedback.
- Character voices are distinct from authorial voice.
- Intentional repetition and complexity can be marked and respected.
- Suggestions cite specific passages.
- The system distinguishes measurable signals from subjective judgments.
- No generic quality score is presented as authoritative.
