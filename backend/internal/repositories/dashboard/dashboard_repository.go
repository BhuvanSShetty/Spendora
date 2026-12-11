package dashboard

import (
	"context"
	"github.com/jackc/pgx/v5/pgxpool"
	"time"

	"expensetracker/internal/domain"
	"github.com/jackc/pgx/v5"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) Dashboard(ctx context.Context, userID, month string) (domain.Dashboard, error) {
	d := domain.Dashboard{Month: month, Currency: "INR", Categories: []domain.CategoryTotal{}}
	start, err := time.Parse("2006-01", month)
	if err != nil {
		return d, domain.ErrInvalid
	}
	tx, err := s.Pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return d, err
	}
	defer tx.Rollback(context.Background())
	from, to := start.Format(time.DateOnly), start.AddDate(0, 1, 0).Format(time.DateOnly)
	err = tx.QueryRow(ctx, `WITH amounts AS (
        SELECT COALESCE(sum(amount_minor) FILTER (WHERE kind='expense'),0) AS expenses,
               COALESCE(sum(amount_minor) FILTER (WHERE kind='refund'),0) AS refunds
        FROM transactions WHERE user_id=$1 AND transaction_date >= $2::date AND transaction_date < $3::date
          AND deleted_at IS NULL AND review_status<>'excluded' AND posting_status='posted'
          AND NOT (kind IN ('income','refund') AND review_status='needs_review')
    ), limits AS (SELECT COALESCE(sum(limit_minor),0) AS budget FROM budgets WHERE user_id=$1 AND month=$2::date)
    SELECT expenses::text,refunds::text,(expenses-refunds)::text,budget::text,(budget-expenses+refunds)::text,
        (SELECT count(*) FROM transactions WHERE user_id=$1 AND transaction_date >= $2::date AND transaction_date < $3::date
          AND deleted_at IS NULL AND review_status='needs_review')
    FROM amounts CROSS JOIN limits`, userID, from, to).Scan(
		&d.ExpenseMinor, &d.RefundMinor, &d.NetSpendingMinor, &d.BudgetMinor, &d.RemainingMinor, &d.NeedsReview,
	)
	if err != nil {
		return d, err
	}
	rows, err := tx.Query(ctx, `SELECT t.category_id::text,COALESCE(c.name,'Uncategorised'),
        sum(CASE WHEN t.kind='refund' THEN -t.amount_minor ELSE t.amount_minor END)::text
        FROM transactions t LEFT JOIN categories c ON c.user_id=t.user_id AND c.id=t.category_id
        WHERE t.user_id=$1 AND t.transaction_date >= $2::date AND t.transaction_date < $3::date
          AND t.deleted_at IS NULL AND t.review_status<>'excluded' AND t.posting_status='posted' AND t.kind IN ('expense','refund')
          AND NOT (t.kind IN ('income','refund') AND t.review_status='needs_review')
        GROUP BY t.category_id,c.name ORDER BY sum(CASE WHEN t.kind='refund' THEN -t.amount_minor ELSE t.amount_minor END) DESC`, userID, from, to)
	if err != nil {
		return d, err
	}
	for rows.Next() {
		var c domain.CategoryTotal
		if err = rows.Scan(&c.CategoryID, &c.Name, &c.NetSpendingMinor); err != nil {
			rows.Close()
			return d, err
		}
		d.Categories = append(d.Categories, c)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return d, err
	}
	return d, tx.Commit(ctx)
}
