package account

import (
	"context"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"

	"expensetracker/internal/domain"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) Accounts(ctx context.Context, userID string) ([]domain.Account, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id::text,name,kind,masked_reference FROM financial_accounts WHERE user_id=$1 ORDER BY name,id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []domain.Account{}
	for rows.Next() {
		var a domain.Account
		if err = rows.Scan(&a.ID, &a.Name, &a.Kind, &a.MaskedReference); err != nil {
			return nil, err
		}
		result = append(result, a)
	}
	return result, rows.Err()
}

func (s *Repository) CreateAccount(ctx context.Context, userID string, a domain.Account) (domain.Account, error) {
	a.ID = domain.NewID()
	_, err := s.Pool.Exec(ctx, `INSERT INTO financial_accounts(id,user_id,name,kind,masked_reference) VALUES($1,$2,$3,$4,$5)`, a.ID, userID, a.Name, a.Kind, a.MaskedReference)
	return a, shared.Translate(err)
}

func (s *Repository) SetAccountReference(ctx context.Context, userID, id, reference string) (domain.Account, error) {
	var a domain.Account
	err := s.Pool.QueryRow(ctx, `UPDATE financial_accounts SET masked_reference=$3 WHERE user_id=$1 AND id=$2 RETURNING id::text,name,kind,masked_reference`, userID, id, reference).Scan(&a.ID, &a.Name, &a.Kind, &a.MaskedReference)
	return a, shared.Translate(err)
}
