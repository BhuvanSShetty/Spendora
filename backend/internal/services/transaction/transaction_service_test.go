package transaction

import (
	"context"
	"errors"
	"testing"

	"expensetracker/internal/domain"
)

type fakeTransactions struct{ writes int }

func (f *fakeTransactions) Transaction(context.Context, string, string) (domain.Transaction, error) {
	return domain.Transaction{}, domain.ErrNotFound
}
func (f *fakeTransactions) Transactions(context.Context, string, domain.TransactionFilter) (domain.TransactionPage, error) {
	return domain.TransactionPage{}, nil
}
func (f *fakeTransactions) CreateTransaction(context.Context, string, string, domain.TransactionInput) (domain.Transaction, bool, error) {
	f.writes++
	return domain.Transaction{}, false, nil
}
func (f *fakeTransactions) ReplaceTransaction(context.Context, string, string, int64, domain.TransactionInput) (domain.Transaction, error) {
	f.writes++
	return domain.Transaction{}, domain.ErrConflict
}
func (f *fakeTransactions) DeleteTransaction(context.Context, string, string, int64) error {
	f.writes++
	return domain.ErrConflict
}

func TestTransactionRulesBeforePersistence(t *testing.T) {
	repo := &fakeTransactions{}
	svc := NewTransactions(repo)
	input := domain.TransactionInput{AmountMinor: -1, Currency: "INR", Kind: "expense", TransactionDate: "2026-12-05", ReviewStatus: "needs_review"}
	if _, _, err := svc.Create(context.Background(), domain.NewID(), domain.NewID(), input); !errors.Is(err, domain.ErrInvalid) || repo.writes != 0 {
		t.Fatal("invalid financial input reached repository")
	}
	input.AmountMinor = 45000
	if _, _, err := svc.Create(context.Background(), domain.NewID(), domain.NewID(), input); err != nil || repo.writes != 1 {
		t.Fatal("valid request not persisted")
	}
	if _, err := svc.Replace(context.Background(), domain.NewID(), domain.NewID(), 1, input); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("optimistic concurrency error was swallowed")
	}
}
