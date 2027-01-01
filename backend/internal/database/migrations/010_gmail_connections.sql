ALTER TABLE capture_events DROP CONSTRAINT capture_events_source_check;
ALTER TABLE capture_events ADD CONSTRAINT capture_events_source_check
    CHECK (source IN ('android_sms', 'ios_shortcut', 'gmail'));
ALTER TABLE capture_events ADD COLUMN bank_reference text;
CREATE INDEX capture_bank_reference ON capture_events(user_id, bank_reference)
    WHERE bank_reference IS NOT NULL AND status = 'linked';

CREATE TABLE gmail_oauth_states (
    state_hash bytea PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    verifier bytea NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE gmail_connections (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email text NOT NULL,
    refresh_token bytea NOT NULL,
    connected_at timestamptz NOT NULL DEFAULT now(),
    last_sync_at timestamptz,
    sync_until timestamptz,
    sync_run uuid,
    sync_error text NOT NULL DEFAULT ''
);
CREATE TABLE gmail_processed_messages (
    user_id uuid NOT NULL REFERENCES gmail_connections(user_id) ON DELETE CASCADE,
    message_id text NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, message_id)
);
