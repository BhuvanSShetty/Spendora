package budget

import (
	"context"
	"errors"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"

	"expensetracker/internal/domain"
	"github.com/jackc/pgx/v5"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) PutBudget(ctx context.Context, userID, categoryID, month string, amount, version int64) (domain.Budget, error) {
	var kind string
	if err := s.Pool.QueryRow(ctx, `SELECT kind FROM categories WHERE user_id=$1 AND id=$2`, userID, categoryID).Scan(&kind); err != nil {
		return domain.Budget{}, shared.Translate(err)
	}
	if kind != "expense" {
		return domain.Budget{}, domain.ErrInvalid
	}
	var b domain.Budget
	var err error
	if version == 0 {
		err = s.Pool.QueryRow(ctx, `INSERT INTO budgets(user_id,category_id,month,limit_minor) VALUES($1,$2,$3::date,$4)
            ON CONFLICT(user_id,category_id,month) DO NOTHING
            RETURNING category_id::text,to_char(month,'YYYY-MM'),limit_minor,version`, userID, categoryID, month+"-01", amount).Scan(&b.CategoryID, &b.Month, &b.LimitMinor, &b.Version)
	} else {
		err = s.Pool.QueryRow(ctx, `UPDATE budgets SET limit_minor=$4,version=version+1,updated_at=now()
            WHERE user_id=$1 AND category_id=$2 AND month=$3::date AND version=$5
            RETURNING category_id::text,to_char(month,'YYYY-MM'),limit_minor,version`, userID, categoryID, month+"-01", amount, version).Scan(&b.CategoryID, &b.Month, &b.LimitMinor, &b.Version)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return b, domain.ErrConflict
	}
	return b, shared.Translate(err)
}

func (s *Repository) Budgets(ctx context.Context, userID, month string) ([]domain.Budget, error) {
	rows, err := s.Pool.Query(ctx, `SELECT category_id::text,to_char(month,'YYYY-MM'),limit_minor,version FROM budgets WHERE user_id=$1 AND month=$2::date ORDER BY category_id`, userID, month+"-01")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []domain.Budget{}
	for rows.Next() {
		var b domain.Budget
		if err = rows.Scan(&b.CategoryID, &b.Month, &b.LimitMinor, &b.Version); err != nil {
			return nil, err
		}
		result = append(result, b)
	}
	return result, rows.Err()
}
