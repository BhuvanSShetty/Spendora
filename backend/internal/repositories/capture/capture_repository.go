package capture

import (
	"context"
	"expensetracker/internal/repositories/shared"
	transactionrepo "expensetracker/internal/repositories/transaction"
	"github.com/jackc/pgx/v5/pgxpool"

	"expensetracker/internal/domain"
	"expensetracker/internal/parser"
	"github.com/jackc/pgx/v5"
	"regexp"
)

type Repository struct{ Pool *pgxpool.Pool }

var savedReferencePattern = regexp.MustCompile(`(?i)^[x*• .-]*[0-9]{4}$`)

// The service parses synchronously; this repository commits the capture, optional
// transaction, and retry receipt atomically. No successful receipt precedes commit.
func (s *Repository) Capture(ctx context.Context, userID, credentialID string, input domain.CaptureInput, prepared domain.PreparedCapture) (domain.Capture, bool, error) {
	return shared.Idempotent(ctx, s.Pool, userID, input.ClientEventID, "capture", input, func(tx pgx.Tx) (domain.Capture, error) {
		capture := domain.Capture{ID: domain.NewID(), ClientEventID: input.ClientEventID, Status: prepared.Status, Reason: prepared.Reason}
		reference := parser.BankReference(input.Message)
		if prepared.Transaction != nil && reference != "" {
			if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, userID+":"+reference); err != nil {
				return capture, err
			}
			var duplicate bool
			if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM capture_events c
				JOIN transactions t ON t.user_id=c.user_id AND t.id=c.transaction_id
				WHERE c.user_id=$1 AND c.bank_reference=$2 AND c.status='linked' AND t.kind=$3)`,
				userID, reference, prepared.Transaction.Kind).Scan(&duplicate); err != nil {
				return capture, err
			}
			if duplicate {
				capture.Status, capture.Reason = "ignored", "duplicate_bank_reference"
				prepared.Transaction = nil
				prepared.EncryptedPayload = nil
			}
		}
		if prepared.Transaction != nil {
			suffix := parser.AccountLastFour(input.Message)
			if suffix != "" {
				rows, err := tx.Query(ctx, `SELECT id::text, masked_reference FROM financial_accounts WHERE user_id=$1`, userID)
				if err != nil {
					return capture, err
				}
				var matches []string
				for rows.Next() {
					var id, reference string
					if err = rows.Scan(&id, &reference); err != nil {
						rows.Close()
						return capture, err
					}
					if savedReferencePattern.MatchString(reference) && reference[len(reference)-4:] == suffix {
						matches = append(matches, id)
					}
				}
				err = rows.Err()
				rows.Close()
				if err != nil {
					return capture, err
				}
				if len(matches) == 1 {
					prepared.Transaction.AccountID = &matches[0]
				}
			}
			t, err := transactionrepo.Insert(ctx, tx, userID, *prepared.Transaction)
			if err != nil {
				return capture, err
			}
			capture.TransactionID = &t.ID
		}
		err := tx.QueryRow(ctx, `INSERT INTO capture_events
            (id,user_id,credential_id,client_event_id,source,sender,encrypted_payload,parser_version,message_received_at,status,reason,transaction_id,bank_reference)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING received_at`,
			capture.ID, userID, shared.Optional(credentialID), input.ClientEventID, prepared.Source, input.Sender, prepared.EncryptedPayload, prepared.ParserVersion, input.MessageReceivedAt, capture.Status, capture.Reason, capture.TransactionID, shared.Optional(reference)).Scan(&capture.ReceivedAt)
		return capture, err
	})
}

func (s *Repository) CaptureByID(ctx context.Context, userID, id string) (domain.Capture, error) {
	var c domain.Capture
	err := s.Pool.QueryRow(ctx, `SELECT id::text,client_event_id::text,status,reason,transaction_id::text,received_at FROM capture_events WHERE user_id=$1 AND id=$2`, userID, id).Scan(&c.ID, &c.ClientEventID, &c.Status, &c.Reason, &c.TransactionID, &c.ReceivedAt)
	return c, shared.Translate(err)
}

func (s *Repository) Captures(ctx context.Context, userID string) ([]domain.Capture, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id::text,client_event_id::text,status,reason,transaction_id::text,received_at FROM capture_events WHERE user_id=$1 ORDER BY received_at DESC,id DESC LIMIT 100`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []domain.Capture{}
	for rows.Next() {
		var c domain.Capture
		if err = rows.Scan(&c.ID, &c.ClientEventID, &c.Status, &c.Reason, &c.TransactionID, &c.ReceivedAt); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

// CaptureMessage and DismissCapture are scoped to the account and unresolved captures.
func (s *Repository) CaptureMessage(ctx context.Context, userID, id string) ([]byte, error) {
	var payload []byte
	err := s.Pool.QueryRow(ctx, `SELECT encrypted_payload FROM capture_events WHERE user_id=$1 AND id=$2 AND status='needs_input'`, userID, id).Scan(&payload)
	return payload, shared.Translate(err)
}

func (s *Repository) DismissCapture(ctx context.Context, userID, id string) error {
	result, err := s.Pool.Exec(ctx, `UPDATE capture_events SET status='ignored', reason='dismissed_by_user' WHERE user_id=$1 AND id=$2 AND status='needs_input'`, userID, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}
