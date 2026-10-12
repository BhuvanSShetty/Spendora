CREATE TABLE users (
    id uuid PRIMARY KEY,
    auth_issuer text NOT NULL,
    auth_subject text NOT NULL,
    display_name text NOT NULL DEFAULT '',
    timezone text NOT NULL DEFAULT 'Asia/Kolkata',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (auth_issuer, auth_subject)
);

CREATE TABLE categories (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    kind text NOT NULL CHECK (kind IN ('expense', 'income')),
    color text NOT NULL DEFAULT '#0F766E',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, id)
);
CREATE UNIQUE INDEX categories_name ON categories(user_id, lower(name), kind);

CREATE TABLE financial_accounts (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    kind text NOT NULL CHECK (kind IN ('bank', 'credit_card', 'cash', 'unknown')),
    masked_reference text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, id)
);

CREATE TABLE capture_credentials (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    token_prefix text NOT NULL,
    token_hash bytea NOT NULL UNIQUE,
    last_used_at timestamptz,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, id)
);

CREATE TABLE subscriptions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source text NOT NULL CHECK (source IN ('local', 'manual')),
    status text NOT NULL CHECK (status IN ('active', 'trialing', 'revoked')),
    period_end timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_access ON subscriptions(user_id, status, period_end);

CREATE TABLE transactions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id uuid,
    category_id uuid,
    amount_minor bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 1000000000000),
    currency text NOT NULL CHECK (currency = 'INR'),
    kind text NOT NULL CHECK (kind IN ('expense', 'income', 'transfer', 'refund')),
    transaction_date date NOT NULL,
    merchant text NOT NULL DEFAULT '' CHECK (length(merchant) <= 200),
    remarks text NOT NULL DEFAULT '' CHECK (length(remarks) <= 2000),
    review_status text NOT NULL CHECK (review_status IN ('needs_review', 'confirmed', 'excluded')),
    posting_status text NOT NULL DEFAULT 'posted' CHECK (posting_status IN ('pending', 'posted', 'reversed')),
    version bigint NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    UNIQUE (user_id, id),
    FOREIGN KEY (user_id, account_id) REFERENCES financial_accounts(user_id, id),
    FOREIGN KEY (user_id, category_id) REFERENCES categories(user_id, id)
);
CREATE INDEX transactions_date ON transactions(user_id, transaction_date DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX transactions_review ON transactions(user_id, review_status, transaction_date) WHERE deleted_at IS NULL;
CREATE INDEX transactions_category ON transactions(user_id, category_id, transaction_date) WHERE deleted_at IS NULL;

CREATE TABLE capture_events (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id uuid,
    client_event_id uuid NOT NULL,
    source text NOT NULL CHECK (source IN ('android_sms', 'ios_shortcut')),
    sender text NOT NULL,
    encrypted_payload bytea NOT NULL,
    parser_version text NOT NULL,
    message_received_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL CHECK (status IN ('linked', 'needs_input', 'ignored')),
    reason text NOT NULL DEFAULT '',
    transaction_id uuid,
    UNIQUE (user_id, client_event_id),
    FOREIGN KEY (user_id, credential_id) REFERENCES capture_credentials(user_id, id),
    FOREIGN KEY (user_id, transaction_id) REFERENCES transactions(user_id, id),
    CHECK ((status = 'linked') = (transaction_id IS NOT NULL))
);
CREATE INDEX captures_review ON capture_events(user_id, status, received_at DESC);

CREATE TABLE budgets (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id uuid NOT NULL,
    month date NOT NULL CHECK (extract(day FROM month) = 1),
    limit_minor bigint NOT NULL CHECK (limit_minor >= 0 AND limit_minor <= 1000000000000),
    version bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, category_id, month),
    FOREIGN KEY (user_id, category_id) REFERENCES categories(user_id, id)
);

CREATE TABLE idempotency_records (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key uuid NOT NULL,
    request_hash bytea NOT NULL,
    response jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, key)
);
