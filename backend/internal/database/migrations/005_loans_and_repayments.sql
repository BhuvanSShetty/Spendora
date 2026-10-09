CREATE TABLE loans (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    direction text NOT NULL CHECK (direction IN ('lent', 'borrowed')),
    amount_minor bigint NOT NULL CHECK (amount_minor BETWEEN 1 AND 1000000000000),
    loan_date date NOT NULL,
    note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loans_workspace_date ON loans (user_id, loan_date DESC, created_at DESC, id);

CREATE TABLE loan_repayments (
    id uuid PRIMARY KEY,
    loan_id uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    amount_minor bigint NOT NULL CHECK (amount_minor BETWEEN 1 AND 1000000000000),
    payment_date date NOT NULL,
    note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loan_repayments_date ON loan_repayments (loan_id, payment_date DESC, created_at DESC, id);
