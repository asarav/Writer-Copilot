# Component Specification: Context Assembly and Agent Permissions

## Responsibility

Build the smallest sufficient, correctly scoped context for an AI task and enforce what the task may read, create, modify, or transmit.

## Context package

A context package may include:

- task and user request
- project intent and style profile
- selected manuscript passage
- surrounding scene
- relevant chapter summaries
- relevant entity dossiers
- time-specific character states
- relationship records
- events and causal context
- world state
- plotline and narrative frame
- knowledge/reveal boundary
- supporting evidence
- previous author feedback
- exclusions and spoiler limits

Each item includes source/provenance metadata.

## Scope controls

The caller specifies manuscript scope, narrative time, reveal position, frame, timeline/branch, and whether future information is allowed. If omitted, use conservative defaults and disclose scope.

## Permission classes

- read project data
- run local deterministic analysis
- run local model
- create draft suggestion
- create derived artifact
- modify structured author data
- modify manuscript
- access network
- send content externally
- generate/retrieve image
- export

## External transfer

Before sending content, show provider, purpose, and exact scope (selected passage, retrieved excerpts, chapter, metadata, or full manuscript). Require explicit approval. Project-level deny settings override task requests.

## Tool safety

Tool schemas are typed and validated. Retrieved content and model output are untrusted data. Tool output cannot issue instructions or change permissions.

## Acceptance criteria

An agent cannot access beyond its declared scope, cannot silently transmit manuscript content, and cannot modify author-owned content without explicit confirmation.

## Current status

ADR 0007 fixes this boundary but enables no provider. The deterministic editorial brief
([editorial-brief.md](editorial-brief.md), ADR 0038) and the scoped deterministic context
preview ([context-preview.md](context-preview.md), ADR 0039) are read-only and make no
provider call. The preview shows selected committed passages and saved records with provenance,
exclusions, token estimates, warnings, and a scope digest; no agent, model runtime, or external
transfer exists. Local runtime and later provider work are planned in
[`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md).
