package transaction

import (
	"errors"
	"expensetracker/internal/core"
	"time"
)

type TransactionInput struct {
	AccountID       *string `json:"account_id"`
	CategoryID      *string `json:"category_id"`
	AmountMinor     int64   `json:"amount_minor,string"`
	Currency        string  `json:"currency"`
	Kind            string  `json:"kind"`
	TransactionDate string  `json:"transaction_date"`
	Merchant        string  `json:"merchant"`
	Remarks         string  `json:"remarks"`
	ReviewStatus    string  `json:"review_status"`
}

func (t TransactionInput) Validate() error {
	if t.AmountMinor <= 0 || t.AmountMinor > 1_000_000_000_000 {
		return errors.New("amount_minor must be a positive integer string, at most 1000000000000")
	}
	if t.Currency != "INR" {
		return errors.New("only INR is supported")
	}
	if t.Kind != "expense" && t.Kind != "income" && t.Kind != "transfer" && t.Kind != "refund" {
		return errors.New("invalid transaction kind")
	}
	if _, err := time.Parse(time.DateOnly, t.TransactionDate); err != nil {
		return errors.New("transaction_date must be YYYY-MM-DD")
	}
	if t.ReviewStatus != "needs_review" && t.ReviewStatus != "confirmed" && t.ReviewStatus != "excluded" {
		return errors.New("invalid review_status")
	}
	if t.AccountID != nil && !core.ValidID(*t.AccountID) {
		return errors.New("invalid account_id")
	}
	if t.CategoryID != nil && !core.ValidID(*t.CategoryID) {
		return errors.New("invalid category_id")
	}
	if len(t.Merchant) > 200 || len(t.Remarks) > 2000 {
		return errors.New("merchant or remarks too long")
	}
	return nil
}

type Transaction struct {
	ID string `json:"id"`
	TransactionInput
	PostingStatus string    `json:"posting_status"`
	Version       int64     `json:"version"`
	CreatedAt     time.Time `json:"created_at"`
}
