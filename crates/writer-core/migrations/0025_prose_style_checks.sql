-- Writer Copilot project database, schema version 25.
-- Phase 6.6 adds deterministic cliché and repeated-phrase signals and the
-- check_prose_style local template. Existing rows and indexes are preserved.
-- Migrations run with foreign keys disabled and are checked before use.

CREATE TABLE editorial_signals_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    char_start INTEGER NOT NULL CHECK (char_start >= 0),
    char_end INTEGER NOT NULL CHECK (char_end >= char_start),
    rule TEXT NOT NULL CHECK (rule IN (
        'long_paragraph', 'long_sentence', 'repeated_opening', 'filler_phrase',
        'cliche_phrase', 'repeated_phrase', 'chapter_metrics'
    )),
    detail TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'intentional', 'dismissed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE CASCADE,
    UNIQUE (project_id, document_id, revision_id, block_id, rule, char_start, char_end)
);

INSERT INTO editorial_signals_new
    (id, project_id, document_id, revision_id, block_id, block_index, char_start, char_end,
     rule, detail, excerpt, status, created_at, updated_at, reviewed_at)
SELECT id, project_id, document_id, revision_id, block_id, block_index, char_start, char_end,
       rule, detail, excerpt, status, created_at, updated_at, reviewed_at
FROM editorial_signals;

DROP TABLE editorial_signals;
ALTER TABLE editorial_signals_new RENAME TO editorial_signals;

CREATE INDEX IF NOT EXISTS idx_editorial_signals_project_status
    ON editorial_signals(project_id, status, rule);
CREATE INDEX IF NOT EXISTS idx_editorial_signals_project_document
    ON editorial_signals(project_id, document_id, block_index);

CREATE TABLE intelligence_runs_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    template_id TEXT NOT NULL CHECK (template_id IN (
        'summarize_scope', 'find_contradictions', 'revision_questions',
        'explain_signals', 'check_prose_style'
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

INSERT INTO intelligence_runs_new
    (id, project_id, template_id, template_version, status, scope_digest, model,
     endpoint_origin, context_tokens, max_output_tokens, timeout_seconds, error_code,
     error_message, created_at, completed_at)
SELECT id, project_id, template_id, template_version, status, scope_digest, model,
       endpoint_origin, context_tokens, max_output_tokens, timeout_seconds, error_code,
       error_message, created_at, completed_at
FROM intelligence_runs;

DROP TABLE intelligence_runs;
ALTER TABLE intelligence_runs_new RENAME TO intelligence_runs;

CREATE INDEX IF NOT EXISTS idx_intelligence_runs_project_created
    ON intelligence_runs(project_id, created_at DESC);

CREATE TABLE intelligence_suggestions_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    template_id TEXT NOT NULL CHECK (template_id IN (
        'summarize_scope', 'find_contradictions', 'revision_questions',
        'explain_signals', 'check_prose_style'
    )),
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'dismissed')),
    created_at TEXT NOT NULL,
    dismissed_at TEXT,
    FOREIGN KEY (project_id, run_id) REFERENCES intelligence_runs(project_id, id) ON DELETE CASCADE
);

INSERT INTO intelligence_suggestions_new
    (id, project_id, run_id, template_id, content, status, created_at, dismissed_at)
SELECT id, project_id, run_id, template_id, content, status, created_at, dismissed_at
FROM intelligence_suggestions;

DROP TABLE intelligence_suggestions;
ALTER TABLE intelligence_suggestions_new RENAME TO intelligence_suggestions;

CREATE INDEX IF NOT EXISTS idx_intelligence_suggestions_run
    ON intelligence_suggestions(run_id);
CREATE INDEX IF NOT EXISTS idx_intelligence_suggestions_project_created
    ON intelligence_suggestions(project_id, created_at DESC);

CREATE TABLE advisory_notes_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    suggestion_id TEXT NOT NULL,
    template_id TEXT NOT NULL CHECK (template_id IN (
        'summarize_scope', 'find_contradictions', 'revision_questions',
        'explain_signals', 'check_prose_style'
    )),
    template_version INTEGER NOT NULL CHECK (template_version > 0),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    observation TEXT NOT NULL CHECK (length(trim(observation)) > 0),
    suggestion TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'intentional', 'dismissed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    decided_at TEXT,
    FOREIGN KEY (project_id, run_id) REFERENCES intelligence_runs(project_id, id) ON DELETE CASCADE,
    FOREIGN KEY (suggestion_id) REFERENCES intelligence_suggestions(id) ON DELETE CASCADE
);

INSERT INTO advisory_notes_new
    (id, project_id, run_id, suggestion_id, template_id, template_version, title,
     observation, suggestion, status, created_at, updated_at, decided_at)
SELECT id, project_id, run_id, suggestion_id, template_id, template_version, title,
       observation, suggestion, status, created_at, updated_at, decided_at
FROM advisory_notes;

DROP TABLE advisory_notes;
ALTER TABLE advisory_notes_new RENAME TO advisory_notes;

CREATE INDEX IF NOT EXISTS idx_advisory_notes_project_created
    ON advisory_notes(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_advisory_notes_suggestion
    ON advisory_notes(suggestion_id);
CREATE INDEX IF NOT EXISTS idx_advisory_notes_project_status
    ON advisory_notes(project_id, status);
