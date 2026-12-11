package transaction

import (
	"context"
	"errors"
	"expensetracker/internal/domain"
	"fmt"
	"github.com/jackc/pgx/v5"
)

func references(ctx context.Context, tx pgx.Tx, userID string, input domain.TransactionInput) error {
	if input.AccountID != nil {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM financial_accounts WHERE user_id=$1 AND id=$2)`, userID, *input.AccountID).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			return domain.ErrInvalid
		}
	}
	if input.CategoryID != nil {
		var kind string
		if err := tx.QueryRow(ctx, `SELECT kind FROM categories WHERE user_id=$1 AND id=$2`, userID, *input.CategoryID).Scan(&kind); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return domain.ErrInvalid
			}
			return err
		}
		want := "expense"
		if input.Kind == "income" {
			want = "income"
		}
		if input.Kind == "transfer" || kind != want {
			return fmt.Errorf("%w: category incompatible with transaction", domain.ErrInvalid)
		}
	}
	return nil
}
