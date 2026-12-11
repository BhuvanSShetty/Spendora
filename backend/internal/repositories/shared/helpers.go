package shared

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"expensetracker/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func Translate(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrNotFound
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			return domain.ErrConflict
		case "23503", "23514", "22P02":
			return domain.ErrInvalid
		}
	}
	return err
}

// Transaction-scoped advisory locking makes concurrent retries wait for the
// original commit, instead of racing and producing duplicate financial records.
func Idempotent[T any](ctx context.Context, pool *pgxpool.Pool, userID, key, operation string, input any, fn func(pgx.Tx) (T, error)) (T, bool, error) {
	var zero T
	b, err := json.Marshal(input)
	if err != nil {
		return zero, false, err
	}
	digest := sha256.Sum256(append([]byte(operation+"\n"), b...))
	tx, err := pool.Begin(ctx)
	if err != nil {
		return zero, false, err
	}
	defer tx.Rollback(context.Background())
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, userID+":"+key); err != nil {
		return zero, false, err
	}
	var hash, response []byte
	err = tx.QueryRow(ctx, `SELECT request_hash,response FROM idempotency_records WHERE user_id=$1 AND key=$2`, userID, key).Scan(&hash, &response)
	if err == nil {
		if !bytes.Equal(hash, digest[:]) {
			return zero, false, domain.ErrConflict
		}
		if err = json.Unmarshal(response, &zero); err != nil {
			return zero, false, err
		}
		return zero, true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return zero, false, err
	}
	result, err := fn(tx)
	if err != nil {
		return zero, false, Translate(err)
	}
	response, err = json.Marshal(result)
	if err != nil {
		return zero, false, err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO idempotency_records(user_id,key,request_hash,response) VALUES($1,$2,$3,$4)`, userID, key, digest[:], response); err != nil {
		return zero, false, err
	}
	if err = tx.Commit(ctx); err != nil {
		return zero, false, err
	}
	return result, false, nil
}

func Optional(value string) any {
	if value == "" {
		return nil
	}
	return value
}
