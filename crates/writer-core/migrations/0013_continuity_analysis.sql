-- Writer Copilot project database, schema version 13.
-- Phase 3.6 stores deterministic continuity findings between confirmed records.
-- Findings are a derived review aid: snapshots and record references only, with
-- no foreign keys to polymorphic record tables so reviewed findings can outlive
-- later record changes and show their stale state.

CREATE TABLE IF NOT EXISTS continuity_findings (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    rule TEXT NOT NULL CHECK (rule IN (
        'fact_value_conflict', 'scene_event_location', 'participant_double_booking'
    )),
    status TEXT NOT NULL CHECK (status IN (
        'possible', 'likely', 'confirmed', 'dismissed'
    )),
    title TEXT NOT NULL,
    explanation TEXT NOT NULL,
    record_a_kind TEXT NOT NULL CHECK (record_a_kind IN ('fact', 'scene', 'event')),
    record_a_id TEXT NOT NULL,
    record_b_kind TEXT NOT NULL CHECK (record_b_kind IN ('fact', 'scene', 'event')),
    record_b_id TEXT NOT NULL,
    review_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    reviewed_at TEXT,
    CHECK (record_a_kind <> record_b_kind OR record_a_id <> record_b_id),
    CHECK (
        (status IN ('confirmed', 'dismissed') AND reviewed_at IS NOT NULL)
        OR (status IN ('possible', 'likely') AND reviewed_at IS NULL)
    )
);

-- Fingerprints are deterministic per rule and sorted record references.
CREATE UNIQUE INDEX IF NOT EXISTS idx_continuity_findings_project_fingerprint
    ON continuity_findings(project_id, fingerprint);
-- Lists filter by status and rule; counts include reviewed rows.
CREATE INDEX IF NOT EXISTS idx_continuity_findings_project_status
    ON continuity_findings(project_id, status);
CREATE INDEX IF NOT EXISTS idx_continuity_findings_project_rule
    ON continuity_findings(project_id, rule);
-- Findings resolve both record sides and record changes can mark them stale.
CREATE INDEX IF NOT EXISTS idx_continuity_findings_record_a
    ON continuity_findings(project_id, record_a_kind, record_a_id);
CREATE INDEX IF NOT EXISTS idx_continuity_findings_record_b
    ON continuity_findings(project_id, record_b_kind, record_b_id);
