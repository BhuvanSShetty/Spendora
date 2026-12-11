package capture

import (
	"errors"
	"expensetracker/internal/core"
	transactions "expensetracker/internal/models/transaction"
	"strings"
	"time"
)

type CaptureInput struct {
	ClientEventID     string    `json:"client_event_id"`
	Sender            string    `json:"sender"`
	Message           string    `json:"message"`
	MessageReceivedAt time.Time `json:"message_received_at"`
}

func (c CaptureInput) Validate() error {
	if !core.ValidID(c.ClientEventID) {
		return errors.New("client_event_id must be a UUID")
	}
	if len(c.Sender) < 1 || len(c.Sender) > 100 || len(strings.TrimSpace(c.Message)) < 1 || len(c.Message) > 8192 {
		return errors.New("invalid sender or message length")
	}
	if c.MessageReceivedAt.IsZero() || c.MessageReceivedAt.After(time.Now().Add(5*time.Minute)) {
		return errors.New("message_received_at is required and must not be in the future")
	}
	return nil
}

type Capture struct {
	ID            string    `json:"id"`
	ClientEventID string    `json:"client_event_id"`
	Status        string    `json:"status"`
	Reason        string    `json:"reason,omitempty"`
	TransactionID *string   `json:"transaction_id"`
	ReceivedAt    time.Time `json:"received_at"`
}

// PreparedCapture is an internal service decision, never an HTTP request model.
type PreparedCapture struct {
	Source           string
	EncryptedPayload []byte
	ParserVersion    string
	Status           string
	Reason           string
	Transaction      *transactions.TransactionInput
}
