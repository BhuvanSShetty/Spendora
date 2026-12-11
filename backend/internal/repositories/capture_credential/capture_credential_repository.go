package capturecredential

import (
	"context"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"
	"time"

	"expensetracker/internal/domain"
	"expensetracker/internal/secure"
)

type Repository struct{ Pool *pgxpool.Pool }

// Alias preserves existing callers while keeping the model independent of SQL.
type Credential = domain.CaptureCredential

func (s *Repository) CreateCredential(ctx context.Context, userID, name string, days int) (domain.CaptureCredential, string, error) {
	token, hash, err := secure.Token()
	if err != nil {
		return domain.CaptureCredential{}, "", err
	}
	c := domain.CaptureCredential{ID: domain.NewID(), Name: name, Prefix: token[:19], ExpiresAt: time.Now().UTC().Add(time.Duration(days) * 24 * time.Hour)}
	_, err = s.Pool.Exec(ctx, `INSERT INTO capture_credentials(id,user_id,name,token_prefix,token_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6)`, c.ID, userID, name, c.Prefix, hash, c.ExpiresAt)
	return c, token, shared.Translate(err)
}

func (s *Repository) Credentials(ctx context.Context, userID string) ([]domain.CaptureCredential, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id::text,name,token_prefix,expires_at,last_used_at,revoked_at FROM capture_credentials WHERE user_id=$1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []domain.CaptureCredential{}
	for rows.Next() {
		var c domain.CaptureCredential
		if err = rows.Scan(&c.ID, &c.Name, &c.Prefix, &c.ExpiresAt, &c.LastUsedAt, &c.RevokedAt); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

func (s *Repository) RevokeCredential(ctx context.Context, userID, id string) error {
	tag, err := s.Pool.Exec(ctx, `UPDATE capture_credentials SET revoked_at=COALESCE(revoked_at,now()) WHERE user_id=$1 AND id=$2`, userID, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (s *Repository) AuthenticateCapture(ctx context.Context, token string) (string, string, error) {
	var userID, id string
	err := s.Pool.QueryRow(ctx, `UPDATE capture_credentials SET last_used_at=now()
        WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()
        RETURNING user_id::text,id::text`, secure.Hash(token)).Scan(&userID, &id)
	return userID, id, shared.Translate(err)
}
