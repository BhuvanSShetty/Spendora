ALTER TABLE gmail_oauth_states
    ADD COLUMN import_history boolean NOT NULL DEFAULT false;

ALTER TABLE gmail_connections
    ADD COLUMN sync_from timestamptz NOT NULL DEFAULT now();

-- Preserve the original 30-day window for connections created before this change.
UPDATE gmail_connections SET sync_from = connected_at - interval '30 days';
