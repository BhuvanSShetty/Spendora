package transaction

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"

	"expensetracker/internal/domain"
	"github.com/jackc/pgx/v5"
)

type Repository struct{ Pool *pgxpool.Pool }

const transactionColumns = `id::text,account_id::text,category_id::text,amount_minor,currency,kind,
    to_char(transaction_date,'YYYY-MM-DD'),merchant,remarks,review_status,posting_status,version,created_at`

type scanner interface{ Scan(...any) error }

func scanTransaction(row scanner) (domain.Transaction, error) {
	var t domain.Transaction
	err := row.Scan(&t.ID, &t.AccountID, &t.CategoryID, &t.AmountMinor, &t.Currency, &t.Kind, &t.TransactionDate, &t.Merchant, &t.Remarks, &t.ReviewStatus, &t.PostingStatus, &t.Version, &t.CreatedAt)
	return t, shared.Translate(err)
}

func Insert(ctx context.Context, tx pgx.Tx, userID string, input domain.TransactionInput) (domain.Transaction, error) {
	if err := references(ctx, tx, userID, input); err != nil {
		return domain.Transaction{}, err
	}
	return scanTransaction(tx.QueryRow(ctx, `INSERT INTO transactions
        (id,user_id,account_id,category_id,amount_minor,currency,kind,transaction_date,merchant,remarks,review_status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING `+transactionColumns,
		domain.NewID(), userID, input.AccountID, input.CategoryID, input.AmountMinor, input.Currency, input.Kind, input.TransactionDate, input.Merchant, input.Remarks, input.ReviewStatus))
}

func (s *Repository) CreateTransaction(ctx context.Context, userID, key string, input domain.TransactionInput) (domain.Transaction, bool, error) {
	return shared.Idempotent(ctx, s.Pool, userID, key, "create-transaction", input, func(tx pgx.Tx) (domain.Transaction, error) { return Insert(ctx, tx, userID, input) })
}

func (s *Repository) Transaction(ctx context.Context, userID, id string) (domain.Transaction, error) {
	return scanTransaction(s.Pool.QueryRow(ctx, `SELECT `+transactionColumns+` FROM transactions WHERE user_id=$1 AND id=$2 AND deleted_at IS NULL`, userID, id))
}

func (s *Repository) ReplaceTransaction(ctx context.Context, userID, id string, version int64, input domain.TransactionInput) (domain.Transaction, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return domain.Transaction{}, err
	}
	defer tx.Rollback(context.Background())
	if err = references(ctx, tx, userID, input); err != nil {
		return domain.Transaction{}, err
	}
	t, err := scanTransaction(tx.QueryRow(ctx, `UPDATE transactions SET account_id=$4,category_id=$5,amount_minor=$6,currency=$7,kind=$8,
        transaction_date=$9,merchant=$10,remarks=$11,review_status=$12,version=version+1,updated_at=now()
        WHERE user_id=$1 AND id=$2 AND version=$3 AND deleted_at IS NULL RETURNING `+transactionColumns,
		userID, id, version, input.AccountID, input.CategoryID, input.AmountMinor, input.Currency, input.Kind, input.TransactionDate, input.Merchant, input.Remarks, input.ReviewStatus))
	if errors.Is(err, domain.ErrNotFound) {
		var exists bool
		if e := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM transactions WHERE user_id=$1 AND id=$2 AND deleted_at IS NULL)`, userID, id).Scan(&exists); e != nil {
			return t, e
		}
		if exists {
			return t, domain.ErrConflict
		}
	}
	if err != nil {
		return t, err
	}
	return t, tx.Commit(ctx)
}

func (s *Repository) DeleteTransaction(ctx context.Context, userID, id string, version int64) error {
	tag, err := s.Pool.Exec(ctx, `UPDATE transactions SET deleted_at=now(),updated_at=now(),version=version+1 WHERE user_id=$1 AND id=$2 AND version=$3 AND deleted_at IS NULL`, userID, id, version)
	if err != nil {
		return err
	}
	if tag.RowsAffected() > 0 {
		return nil
	}
	var exists bool
	if err = s.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM transactions WHERE user_id=$1 AND id=$2 AND deleted_at IS NULL)`, userID, id).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return domain.ErrConflict
	}
	return domain.ErrNotFound
}

type Cursor = domain.TransactionCursor

type TransactionFilter = domain.TransactionFilter
type TransactionPage = domain.TransactionPage

func (s *Repository) Transactions(ctx context.Context, userID string, f TransactionFilter) (TransactionPage, error) {
	result := TransactionPage{Items: []domain.Transaction{}}
	rows, err := s.Pool.Query(ctx, `SELECT `+transactionColumns+` FROM transactions
        WHERE user_id=$1 AND deleted_at IS NULL
        AND ($2::date IS NULL OR transaction_date >= $2::date)
        AND ($3::date IS NULL OR transaction_date <= $3::date)
        AND ($4::uuid IS NULL OR category_id=$4::uuid)
        AND ($5::text IS NULL OR review_status=$5::text)
        AND ($6::date IS NULL OR (transaction_date,id)<($6::date,$7::uuid))
        ORDER BY transaction_date DESC,id DESC LIMIT $8`, userID, shared.Optional(f.From), shared.Optional(f.To), shared.Optional(f.CategoryID), shared.Optional(f.ReviewStatus), shared.Optional(f.Cursor.Date), shared.Optional(f.Cursor.ID), f.Limit+1)
	if err != nil {
		return result, err
	}
	defer rows.Close()
	for rows.Next() {
		t, e := scanTransaction(rows)
		if e != nil {
			return result, e
		}
		result.Items = append(result.Items, t)
	}
	if err = rows.Err(); err != nil {
		return result, err
	}
	if len(result.Items) > f.Limit {
		result.Items = result.Items[:f.Limit]
		last := result.Items[len(result.Items)-1]
		b, _ := json.Marshal(Cursor{Date: last.TransactionDate, ID: last.ID})
		result.NextCursor = base64.RawURLEncoding.EncodeToString(b)
	}
	return result, nil
}
