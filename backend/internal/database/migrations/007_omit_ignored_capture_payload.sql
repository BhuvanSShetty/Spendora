ALTER TABLE capture_events
    ALTER COLUMN encrypted_payload DROP NOT NULL;

UPDATE capture_events
SET encrypted_payload = NULL
WHERE status = 'ignored' AND reason = 'non_transaction_or_unsuccessful';

ALTER TABLE capture_events
    ADD CONSTRAINT capture_payload_required_unless_ignored
    CHECK (status = 'ignored' OR encrypted_payload IS NOT NULL);
