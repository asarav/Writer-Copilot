-- Writer Copilot project database, schema version 11.
-- Phase 3.3 stores deterministic dialogue attribution suggestions in committed revisions.
-- Dialogue attributions are derived data. Confirmed and rejected rows are author decisions.

CREATE TABLE IF NOT EXISTS dialogue_attributions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    block_index INTEGER NOT NULL CHECK (block_index >= 0),
    quote_char_start INTEGER NOT NULL CHECK (quote_char_start >= 0),
    quote_char_end INTEGER NOT NULL CHECK (quote_char_end > quote_char_start),
    quote_text TEXT NOT NULL CHECK (length(trim(quote_text)) > 0),
    excerpt TEXT NOT NULL CHECK (length(trim(excerpt)) > 0),
    excerpt_start INTEGER NOT NULL CHECK (excerpt_start >= 0 AND excerpt_start <= length(excerpt)),
    status TEXT NOT NULL CHECK (status IN (
        'unattributed', 'candidate', 'ambiguous', 'confirmed', 'rejected'
    )),
    speaker_entity_id TEXT,
    addressee_entity_id TEXT,
    tag_verb TEXT NOT NULL DEFAULT '',
    tag_position TEXT NOT NULL DEFAULT 'none' CHECK (tag_position IN ('before', 'after', 'none')),
    basis TEXT NOT NULL CHECK (basis IN (
        'explicit_tag', 'pronoun_tag', 'no_tag', 'ambiguous_tag'
    )),
    explanation TEXT NOT NULL,
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    CHECK (
        (status = 'confirmed' AND speaker_entity_id IS NOT NULL AND reviewed_at IS NOT NULL)
        OR (status = 'rejected' AND speaker_entity_id IS NULL AND reviewed_at IS NOT NULL)
        OR (
            status IN ('unattributed', 'candidate', 'ambiguous')
            AND speaker_entity_id IS NULL
            AND reviewed_at IS NULL
        )
    ),
    CHECK (status <> 'rejected' OR addressee_entity_id IS NULL),
    CHECK (
        speaker_entity_id IS NULL
        OR addressee_entity_id IS NULL
        OR speaker_entity_id <> addressee_entity_id
    ),
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
    FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE RESTRICT,
    FOREIGN KEY (speaker_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    FOREIGN KEY (addressee_entity_id) REFERENCES entities(id) ON DELETE RESTRICT,
    UNIQUE (revision_id, block_index, quote_char_start, quote_char_end)
);

CREATE INDEX IF NOT EXISTS idx_dialogue_attributions_project_status
    ON dialogue_attributions(project_id, status, updated_at);

CREATE INDEX IF NOT EXISTS idx_dialogue_attributions_project_document_revision
    ON dialogue_attributions(project_id, document_id, revision_id);

CREATE INDEX IF NOT EXISTS idx_dialogue_attributions_project_speaker
    ON dialogue_attributions(project_id, speaker_entity_id)
    WHERE speaker_entity_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dialogue_attributions_project_addressee
    ON dialogue_attributions(project_id, addressee_entity_id)
    WHERE addressee_entity_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS dialogue_speaker_candidates (
    project_id TEXT NOT NULL,
    attribution_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    match_kind TEXT NOT NULL CHECK (match_kind IN ('name', 'alias')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (attribution_id, entity_id),
    FOREIGN KEY (attribution_id) REFERENCES dialogue_attributions(id) ON DELETE CASCADE,
    FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_dialogue_speaker_candidates_project_entity
    ON dialogue_speaker_candidates(project_id, entity_id);
