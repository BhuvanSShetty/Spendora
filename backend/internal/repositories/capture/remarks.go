package capture

import (
	"context"
	"expensetracker/internal/domain"
	"expensetracker/internal/repositories/shared"
)

// Only the key that submitted the capture can add remarks to its still-pending
// transaction. Retries with the same remarks succeed without another update.
func (s *Repository) AddCaptureRemarks(ctx context.Context, userID, credentialID, captureID, remarks string) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(context.Background())
	var id, status, current string
	err = tx.QueryRow(ctx, `SELECT t.id::text,t.review_status,t.remarks FROM transactions t JOIN capture_events c ON t.id=c.transaction_id AND t.user_id=c.user_id WHERE c.user_id=$1 AND c.credential_id=$2 AND c.id=$3 AND c.status='linked' AND t.deleted_at IS NULL FOR UPDATE OF t`, userID, credentialID, captureID).Scan(&id, &status, &current)
	if err != nil {
		return shared.Translate(err)
	}
	if status != "needs_review" {
		return domain.ErrConflict
	}
	if remarks == "" || remarks == current {
		return nil
	}
	if current != "" {
		return domain.ErrConflict
	}
	_, err = tx.Exec(ctx, `UPDATE transactions SET remarks=$3,version=version+1,updated_at=now() WHERE user_id=$1 AND id=$2`, userID, id, remarks)
	if err != nil {
		return shared.Translate(err)
	}
	return tx.Commit(ctx)
}
