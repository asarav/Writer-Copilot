# ADR 0010: Local import and export conversion

- **Date:** 2026-12-13
- **Status:** accepted
- **Requirements:** WS-005, WS-007, PR-003, PR-004, PR-007
- **Related:** ADR 0002, ADR 0003, ADR 0004, ADR 0005

## Context

M3 adds manuscript import and export. The product must preserve the original source, run
offline, report conversion limits, and avoid sending unpublished text to a converter service.
The project also needs to choose a converter stack and decide how far DOCX and PDF support go
in this milestone.

## Decision

- **Local conversion only.** TXT and Markdown are read and written in `coauthor-core`. DOCX is
  read locally from the ZIP container's `word/document.xml`; no external process, network call,
  or cloud service is used.
- **Formats in M3.** Import: TXT, Markdown, DOCX. Export: Markdown and plain text. DOCX export
  and PDF are deferred and recorded in `docs/planning/deferred-work.md`.
- **One file becomes one chapter.** Headings inside the file are preserved as manuscript
  headings. Chapter splitting and multi-document import are deferred until the tree mapping and
  conflict rules are designed.
- **Original source preservation.** Before conversion, the file bytes are copied atomically to
  `imports/<import-id>/source.<extension>`. The `imports` table records the source path, format,
  SHA-256, converter version, warnings, and time. Conversion never writes revision files
  directly; it goes through the normal document and revision services.
- **Warnings, not silence.** Tables, list numbering, images, links, underline, and heading levels
  below three become explicit warnings. Supported emphasis, headings, block quotes, lists, code
  blocks, and scene breaks map to ProseMirror nodes.
- **Deterministic export.** Export reads committed current revisions in book/document order.
  Drafts are excluded. The staging file is written atomically and moved into `exports/`; the
  audit event records the path, format, content hash, counts, and revision IDs. File names carry
  a timestamp and short unique suffix, not content that changes per run.
- **DOCX reader.** Use the `zip` crate to open the container and `quick-xml` to read
  `word/document.xml`. Both are permissively licensed and run in process. DOCX is a transport
  format, not the canonical manuscript format.

## Alternatives considered

- **Pandoc subprocess.** Excellent fidelity, but a large external binary, platform packaging,
  and process-isolation work for a first import pass.
- **Mammoth or another JavaScript converter.** The renderer would own parsing, contradicting the
  Rust-owns-persistence boundary and making large-file work harder to move off the UI thread.
- **`docx-rs` for reading.** Primarily a writer; reading fidelity and paragraph style access were
  less direct than the small focused XML reader.
- **Cloud conversion.** Violates the local-first and consent requirements for unpublished text.
- **Start with DOCX export and PDF.** Larger fidelity surface. Markdown and TXT cover
  portability and round-trip verification first.

## Consequences

- DOCX support is intentionally partial and reports what it cannot preserve.
- Round-trip tests use Markdown and a declared word-count tolerance because project export adds
  book and chapter headings.
- The converter version is stored with each import so a later parser change can be identified.
- A damaged DOCX or an unsupported extension leaves the project unchanged.
- PDF, DOCX export, EPUB, and project archive export need their own decisions before implementation.
