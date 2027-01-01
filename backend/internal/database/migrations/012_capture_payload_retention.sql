ALTER TABLE capture_events DROP CONSTRAINT capture_payload_required_unless_ignored;
ALTER TABLE capture_events ADD CONSTRAINT capture_payload_required_unless_ignored
    CHECK (status = 'ignored' OR encrypted_payload IS NOT NULL OR status = 'linked');

CREATE INDEX capture_payload_retention ON capture_events(received_at)
    WHERE status = 'linked' AND encrypted_payload IS NOT NULL;
