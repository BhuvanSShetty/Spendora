package loan

import (
	"context"

	"expensetracker/internal/domain"
	"expensetracker/internal/models/loan"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repository struct {
	Pool *pgxpool.Pool
}

func (r *Repository) Loans(ctx context.Context, userID string) ([]loan.Loan, error) {
	rows, err := r.Pool.Query(ctx, `SELECT l.id::text, l.name, l.direction, l.amount_minor,
		to_char(l.loan_date, 'YYYY-MM-DD'), l.note, COALESCE(sum(p.amount_minor), 0)::bigint
		FROM loans l LEFT JOIN loan_repayments p ON p.loan_id=l.id
		WHERE l.user_id=$1 GROUP BY l.id ORDER BY l.loan_date DESC, l.created_at DESC, l.id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []loan.Loan{}
	for rows.Next() {
		var item loan.Loan
		if err := rows.Scan(&item.ID, &item.Name, &item.Direction, &item.AmountMinor, &item.Date, &item.Note, &item.RepaidMinor); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *Repository) CreateLoan(ctx context.Context, userID, key string, input loan.Input) (loan.Loan, bool, error) {
	return shared.Idempotent(ctx, r.Pool, userID, key, "create-loan", input, func(tx pgx.Tx) (loan.Loan, error) {
		item := loan.Loan{ID: domain.NewID(), Input: input}
		_, err := tx.Exec(ctx, `INSERT INTO loans(id, user_id, name, direction, amount_minor, loan_date, note)
			VALUES($1,$2,$3,$4,$5,$6,$7)`, item.ID, userID, item.Name, item.Direction, item.AmountMinor, item.Date, item.Note)
		return item, err
	})
}

func (r *Repository) LoanRepayments(ctx context.Context, userID, loanID string) ([]loan.Repayment, error) {
	var id string
	err := r.Pool.QueryRow(ctx, "SELECT id::text FROM loans WHERE user_id=$1 AND id=$2", userID, loanID).Scan(&id)
	if err != nil {
		return nil, shared.Translate(err)
	}
	rows, err := r.Pool.Query(ctx, `SELECT id::text, amount_minor, to_char(payment_date, 'YYYY-MM-DD'), note
		FROM loan_repayments WHERE loan_id=$1 ORDER BY payment_date DESC, created_at DESC, id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []loan.Repayment{}
	for rows.Next() {
		var item loan.Repayment
		if err := rows.Scan(&item.ID, &item.AmountMinor, &item.Date, &item.Note); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *Repository) CreateRepayment(ctx context.Context, userID, loanID, key string, input loan.RepaymentInput) (loan.Loan, bool, error) {
	return shared.Idempotent(ctx, r.Pool, userID, key, "repay-loan:"+loanID, input, func(tx pgx.Tx) (loan.Loan, error) {
		var item loan.Loan
		item.ID = loanID

		// Serialize repayments for this loan before reading its balance.
		err := tx.QueryRow(ctx, `SELECT name, direction, amount_minor, to_char(loan_date, 'YYYY-MM-DD'), note
			FROM loans WHERE user_id=$1 AND id=$2 FOR UPDATE`, userID, loanID).
			Scan(&item.Name, &item.Direction, &item.AmountMinor, &item.Date, &item.Note)
		if err != nil {
			return item, err
		}
		if input.Date < item.Date {
			return item, loan.ErrBeforeLoan
		}
		err = tx.QueryRow(ctx, `SELECT COALESCE(sum(amount_minor), 0)::bigint
			FROM loan_repayments WHERE loan_id=$1`, loanID).Scan(&item.RepaidMinor)
		if err != nil {
			return item, err
		}
		if input.AmountMinor > item.AmountMinor-item.RepaidMinor {
			return item, loan.ErrExceedsBalance
		}

		_, err = tx.Exec(ctx, `INSERT INTO loan_repayments(id, loan_id, amount_minor, payment_date, note)
			VALUES($1,$2,$3,$4,$5)`, domain.NewID(), loanID, input.AmountMinor, input.Date, input.Note)
		item.RepaidMinor += input.AmountMinor
		return item, err
	})
}
