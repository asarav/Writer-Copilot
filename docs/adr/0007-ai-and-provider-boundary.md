# ADR 0007: AI Model and Provider Boundary

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** PR-002, PR-004, PR-008, PR-009, NI-008, VZ-004, VZ-005
- **Related:** ADR 0004, ADR 0035, ADR 0038, ADR 0039, ADR 0040
- **Specification:** [Context assembly and agent permissions](../components/context-assembly-and-agent-permissions.md), [Local assistant](../components/local-assistant.md), [Editorial signals](../components/editorial-signals.md), [Editorial brief](../components/editorial-brief.md)

## Context

The roadmap and product name imply optional model assistance, and several requirements call for
replaceable models or providers with explicit consent. The build is local-first: the writing
core, imports and exports, deterministic extraction, signals, continuity checks, and the
editorial brief work offline with no API keys and no network calls. Earlier documents referred
to ADR 0007 as open without recording the boundary future provider work must respect.

## Decision

1. **Deterministic and local analysis comes first.** Existing rules, extraction, continuity,
   and the editorial brief stay deterministic and available without a model or network. A
   future model feature must add value on top of them, not replace them.

2. **This ADR enables no provider by itself.** No provider SDK, API key, credential, external
   network request, telemetry, or external service is added by this decision. Later approved
   slices may add local or external capabilities only through this boundary; ADR 0040 defines
   the opt-in loopback-only local runtime and still enables no external provider.

3. **Replaceable capability boundary.** Future model use goes through narrow capability
   interfaces (for example advisory text review, embeddings, or image retrieval/generation)
   rather than provider types in the domain model. Provider and model choices stay
   configuration, not persisted domain identity. Any future derived output stores provenance
   (provider, model, prompt/template version, settings hash, scope) separately from author-owned
   records and manuscript revisions so the provider can be replaced later.

4. **Explicit per-transfer consent.** Before any content leaves the machine, the author sees
   the provider, purpose, and exact scope (selection, passage, chapter, retrieved excerpts,
   records, or full manuscript), and explicitly approves that transfer. Consent is off by
   default, is not bundled with unrelated actions, can be denied at project level, and can be
   revoked. Local processing still identifies the local model and scope. Project-level deny
   settings override task requests.

5. **Advisory, cited output only.** Model output is untrusted draft material. It must cite the
   passages or records it relies on, keep uncertainty visible, and never edit the manuscript,
   canon, review states, or manuscript files automatically. Authors accept, edit, or reject
   suggestions through existing review and editing flows. No model output is presented as an
   objective literary quality score.

6. **Secrets and project data stay separate.** Provider credentials belong in OS-protected
   storage or environment configuration, never in project folders, manifests, `.coauthorarchive`
   files, exports, audit payloads, or logs. Project portability must not depend on a provider.
   No telemetry or automatic upload is added.

7. **Replaceable local and external ordering.** When provider work starts, local models run
   before optional external providers. External providers remain optional adapters behind the
   same capability boundary and consent gate.

## Alternatives rejected

- **Leave provider questions open while adding model calls.** Rejected because convenient
  provider-specific code would leak into DTOs, storage, and UI, and could silently transmit
  manuscript content or create lock-in.
- **Ship a bundled model and enable it by default.** Rejected because it changes offline
  behaviour, licensing, download size, and privacy expectations before an explicit opt-in and
  a runtime design exist.
- **Let suggestions edit the manuscript directly.** Rejected by PR-002 and the author-control
  model: revisions and canon changes stay explicit author actions through normal services.
- **Store provider-specific output as canon or manuscript truth.** Rejected because derived
  model output must remain rebuildable, provenance-tagged, and replaceable.

## Consequences

- ADR 0007 is no longer an open question. It fixes the boundary and privacy rules; no provider
  is implemented, so PR-008 remains deferred until a replaceable provider implementation exists.
- PR-002 and PR-009 are satisfied for the current deterministic build and remain constraints on
  every future provider slice.
- Phase 6.1's editorial brief is deterministic and read-only (ADR 0038), and Phase 6.2's scoped
  context preview is deterministic, read-only, and sends nothing (ADR 0039). ADR 0040 adds an
  opt-in, author-triggered local model runtime over loopback HTTP only, with schema 23
  provenance and advisory drafts that never edit manuscript or canon
  ([local-assistant.md](../components/local-assistant.md)).
- Provider or send work must implement consent, scope preview, provenance, and citation checks
  before enabling any external transfer. External providers remain Phase 6.4 and are not
  enabled by ADR 0040.
- Retrieved or generated images for Phase 5.5 still require license review and a consent-gated
  provider contract; this ADR does not approve image providers.
- Tests for future provider work must prove: no network by default, scope shown before send,
  deny overrides, no silent edits, citation anchoring and staleness, and absence of secrets in
  project archives and logs.
