-- Review reminders are opt-in and tied to a verified account email address.
CREATE TABLE review_reminder_preferences (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    enabled boolean NOT NULL DEFAULT false,
    reminder_time time NOT NULL DEFAULT '21:00',
    timezone text NOT NULL DEFAULT 'Asia/Kolkata',
    verified_email text NOT NULL DEFAULT '',
    verification_hash bytea,
    verification_expires_at timestamptz,
    last_verification_sent_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE review_reminder_deliveries (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reminder_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','sending','sent','skipped','failed')),
    payload jsonb,
    attempts integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id,reminder_date)
);
CREATE INDEX review_reminder_pending ON review_reminder_deliveries(status, next_attempt_at);
