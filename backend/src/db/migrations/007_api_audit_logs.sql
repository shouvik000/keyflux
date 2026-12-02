CREATE TABLE IF NOT EXISTS api_audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    project_id BIGINT NOT NULL
        REFERENCES projects(id) ON DELETE CASCADE,

    actor_user_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    actor_api_key_id BIGINT
        REFERENCES api_keys(id) ON DELETE SET NULL,

    target_api_key_id BIGINT
        REFERENCES api_keys(id) ON DELETE SET NULL,

    event_type VARCHAR(80) NOT NULL,

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    ip_address INET,

    user_agent TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT api_audit_logs_metadata_object
        CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_api_audit_project_created
    ON api_audit_logs(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_api_audit_target_key_created
    ON api_audit_logs(target_api_key_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_api_audit_event_created
    ON api_audit_logs(project_id, event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_api_audit_actor_key_created
    ON api_audit_logs(actor_api_key_id, created_at DESC);
