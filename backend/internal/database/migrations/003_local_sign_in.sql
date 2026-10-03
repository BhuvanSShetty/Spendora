CREATE TABLE local_sign_in (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email text NOT NULL,
    salt bytea NOT NULL,
    password_hash bytea NOT NULL
);

CREATE TABLE local_sessions (
    token_hash bytea PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES local_sign_in(user_id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
