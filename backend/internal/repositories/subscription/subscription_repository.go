package subscription

import (
	"context"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"
	"time"

	"expensetracker/internal/domain"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) GrantCapture(ctx context.Context, userID, source string, days int) error {
	if days < 1 || days > 366 || (source != "manual" && source != "local") {
		return domain.ErrInvalid
	}
	_, err := s.Pool.Exec(ctx, `INSERT INTO subscriptions(id,user_id,source,status,period_end) VALUES($1,$2,$3,'active',$4)`, domain.NewID(), userID, source, time.Now().Add(time.Duration(days)*24*time.Hour))
	return shared.Translate(err)
}

func (s *Repository) CanCapture(ctx context.Context, userID string) (bool, error) {
	var allowed bool
	err := s.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM subscriptions WHERE user_id=$1 AND status IN ('active','trialing') AND period_end>now())`, userID).Scan(&allowed)
	return allowed, err
}
