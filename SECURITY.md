# Security policy

## Reporting a vulnerability

Do not open a public issue for a vulnerability that could expose manuscript data, bypass the
project lock, escape a project directory, execute code, or corrupt revision history.

Use GitHub's private vulnerability reporting for this repository (Security → Advisories →
Report a vulnerability). If that is unavailable, contact the maintainers through the repository's
private channel and include:

- affected version or commit;
- operating system and installation method;
- a minimal reproduction;
- impact, including whether manuscript text or files are exposed;
- any suggested fix or mitigation.

You should receive an acknowledgement within a reasonable time. Please allow a fix and release
before public disclosure.

## Threat model

Writer Copilot is a local desktop application. The most important assets are:

- manuscript text and revision history;
- project metadata and file layout;
- provider credentials for future optional integrations;
- the integrity of the project lock and schema.

Trust boundaries:

- The React renderer is less trusted than the Rust core. Commands validate input; the renderer
  cannot write project files or SQLite directly.
- Imported files and external model output are untrusted content. They must be validated and
  recorded with provenance, never executed.
- A project directory may be moved, copied, or tampered with outside the app. Path traversal,
  malformed manifests, corrupt drafts, and unsupported schemas must fail safely.

## Current protections

- Tauri capabilities limit plugin access; the dialog plugin is used for folder selection.
- A restrictive CSP is configured for the app.
- Project paths derived from IDs are checked for traversal in the revision store.
- Revision writes are atomic and append-only. Autosave drafts are separate from committed history.
- The project lock prevents two processes from writing the same project.
- Unsupported or newer schemas are rejected with an actionable error.
- No telemetry or automatic network transfer is implemented.

## Known limitations

- Windows is the only runtime-tested platform. macOS and Linux hardening is later work.
- The browser preview mock is not a security boundary; it is a development aid.
- Future AI/provider integrations will require a separate threat model covering consent, content
  scope, credential storage, and provenance.
- Native packaging, update signing, and installer hardening are not yet implemented.

## Dependency policy

- Prefer maintained dependencies with compatible licences.
- Review new dependencies for install scripts, network behavior, and transitive weight.
- Do not add a dependency that uploads data by default.
- Keep `Cargo.lock` and `pnpm-lock.yaml` committed and review lockfile changes.
