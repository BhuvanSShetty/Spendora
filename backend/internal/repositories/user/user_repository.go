package user

import (
	"context"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"

	"expensetracker/internal/domain"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) Identity(ctx context.Context, issuer, subject string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `INSERT INTO users(id,auth_issuer,auth_subject) VALUES($1,$2,$3)
        ON CONFLICT(auth_issuer,auth_subject) DO UPDATE SET auth_subject=EXCLUDED.auth_subject
        RETURNING id::text,display_name,timezone`, domain.NewID(), issuer, subject).Scan(&u.ID, &u.DisplayName, &u.Timezone)
	return u, err
}

func (s *Repository) User(ctx context.Context, id string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `SELECT id::text,display_name,timezone,COALESCE((SELECT email FROM local_sign_in WHERE user_id=users.id), ''),CASE WHEN profile_photo_key IS NULL THEN 0 ELSE profile_photo_version END, EXISTS(SELECT 1 FROM gmail_connections WHERE user_id=users.id) FROM users WHERE id=$1`, id).Scan(&u.ID, &u.DisplayName, &u.Timezone, &u.Email, &u.PhotoVersion, &u.GmailConnected)
	return u, shared.Translate(err)
}

func (s *Repository) PhotoKey(ctx context.Context, userID string) (string, error) {
	var key string
	err := s.Pool.QueryRow(ctx, `SELECT COALESCE(profile_photo_key,'') FROM users WHERE id=$1`, userID).Scan(&key)
	return key, shared.Translate(err)
}

// SwapPhotoKey returns the previous key only after the new reference is committed.
func (s *Repository) SwapPhotoKey(ctx context.Context, userID, key string) (string, int64, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return "", 0, err
	}
	defer tx.Rollback(ctx)
	var previous string
	if err = tx.QueryRow(ctx, `SELECT COALESCE(profile_photo_key,'') FROM users WHERE id=$1 FOR UPDATE`, userID).Scan(&previous); err != nil {
		return "", 0, shared.Translate(err)
	}
	var version int64
	err = tx.QueryRow(ctx, `UPDATE users SET profile_photo_key=NULLIF($2,''),profile_photo_version=profile_photo_version+1 WHERE id=$1 RETURNING profile_photo_version`, userID, key).Scan(&version)
	if err != nil {
		return "", 0, shared.Translate(err)
	}
	if err = tx.Commit(ctx); err != nil {
		return "", 0, err
	}
	return previous, version, nil
}

func (s *Repository) SetDisplayName(ctx context.Context, userID, name string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `UPDATE users SET display_name=$2 WHERE id=$1
		RETURNING id::text,display_name,timezone`, userID, name).Scan(&u.ID, &u.DisplayName, &u.Timezone)
	return u, shared.Translate(err)
}
