package user

import (
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"
	"context"

	"expensetracker/internal/domain"
)

type Repository struct { Pool *pgxpool.Pool }

func (s *Repository) Identity(ctx context.Context, issuer, subject string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `INSERT INTO users(id,auth_issuer,auth_subject) VALUES($1,$2,$3)
        ON CONFLICT(auth_issuer,auth_subject) DO UPDATE SET auth_subject=EXCLUDED.auth_subject
        RETURNING id::text,display_name,timezone`, domain.NewID(), issuer, subject).Scan(&u.ID, &u.DisplayName, &u.Timezone)
	return u, err
}

func (s *Repository) User(ctx context.Context, id string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `SELECT id::text,display_name,timezone,COALESCE((SELECT email FROM local_sign_in WHERE user_id=users.id), '') FROM users WHERE id=$1`, id).Scan(&u.ID, &u.DisplayName, &u.Timezone, &u.Email)
	return u, shared.Translate(err)
}

func (s *Repository) SetDisplayName(ctx context.Context, userID, name string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `UPDATE users SET display_name=$2 WHERE id=$1
		RETURNING id::text,display_name,timezone`, userID, name).Scan(&u.ID, &u.DisplayName, &u.Timezone)
	return u, shared.Translate(err)
}
