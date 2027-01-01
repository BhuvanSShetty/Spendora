CREATE TABLE password_resets (
    user_id uuid PRIMARY KEY REFERENCES local_sign_in(user_id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL
);
