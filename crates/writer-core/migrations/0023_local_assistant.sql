-- Writer Copilot project database, schema version 23.
-- Phase 6.3 stores opt-in local assistant permission and untrusted draft
-- provenance. No secrets, request bodies, streamed chunks, recovery drafts, or
-- settings are stored in project rows.

CREATE TABLE IF NOT EXISTS project_assistant_settings (
    project_id TEXT PRIMARY KEY NOT NULL,
    allow_local_assistant INTEGER NOT NULL DEFAULT 0 CHECK (allow_local_assistant IN (0, 1)),
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS intelligence_runs (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    template_id TEXT NOT NULL CHECK (template_id IN (
        'summarize_scope', 'find_contradictions', 'revision_questions', 'explain_signals'
    )),
    template_version INTEGER NOT NULL CHECK (template_version > 0),
    status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'cancelled', 'failed')),
    scope_digest TEXT NOT NULL CHECK (length(scope_digest) > 0),
    model TEXT NOT NULL CHECK (length(model) > 0),
    endpoint_origin TEXT NOT NULL CHECK (endpoint_origin LIKE 'http://%'),
    context_tokens INTEGER NOT NULL CHECK (context_tokens >= 0),
    max_output_tokens INTEGER NOT NULL CHECK (max_output_tokens > 0),
    timeout_seconds INTEGER NOT NULL CHECK (timeout_seconds > 0),
    error_code TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT,
    UNIQUE (project_id, id)
);

CREATE INDEX IF NOT EXISTS idx_intelligence_runs_project_created
    ON intelligence_runs(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS intelligence_suggestions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    template_id TEXT NOT NULL CHECK (template_id IN (
        'summarize_scope', 'find_contradictions', 'revision_questions', 'explain_signals'
    )),
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'dismissed')),
    created_at TEXT NOT NULL,
    dismissed_at TEXT,
    FOREIGN KEY (project_id, run_id) REFERENCES intelligence_runs(project_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_intelligence_suggestions_run
    ON intelligence_suggestions(run_id);
CREATE INDEX IF NOT EXISTS idx_intelligence_suggestions_project_created
    ON intelligence_suggestions(project_id, created_at DESC);
