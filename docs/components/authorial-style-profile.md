# Component Specification: Authorial Style Profile

## Responsibility

Represent the author's intended prose characteristics and provide contextual preferences for editorial analysis and generation.

## Implemented foundation (Phase 2.6)

One local project profile stores audience, genres, point of view, tense, narrative distance, voice
notes, style preferences, an avoid list, and content boundaries. Point of view, tense, and distance
use fixed values. The profile is edited in the Project dialog and audited on every update. It has
no evidence, review, archive, or history.

This foundation does not analyze prose, score writing, or call a model. Global, book, narrator,
character, and scene-level layers remain later work.

## Profile layers

- global author preferences (optional)
- project style profile
- book/volume overrides
- narrator and POV profiles
- character speech profiles
- scene-specific intentional deviations

## Profile dimensions

- complexity and accessibility
- vocabulary and diction
- sentence rhythm and syntax
- paragraph density
- descriptive density
- imagery and metaphor
- dialogue style
- exposition style
- emotional explicitness
- tone and atmosphere
- preferred and discouraged rhetorical patterns

## Examples

Allow passages to be marked:

- representative of desired style
- style to avoid
- preferred dialogue
- preferred description
- preferred rhythm
- intentionally unusual
- context-specific exception

## Learning from feedback

Accepted/rejected suggestions may inform preferences only through explicit user confirmation or a transparent proposed profile update. Do not infer permanent preferences from a single action.

## Evaluation

Compare text against the relevant profile and context. Report mismatches as possible deviations, not errors. Support purposeful evolution across the manuscript.

## Acceptance criteria

The same passage may be judged differently under different author profiles, and the system can explain which preference influenced a recommendation.
