package transaction

import (
	"context"
	"fmt"

	"expensetracker/internal/domain"
)

type TransactionRepository interface {
	CreateTransaction(context.Context, string, string, domain.TransactionInput) (domain.Transaction, bool, error)
	ReplaceTransaction(context.Context, string, string, int64, domain.TransactionInput) (domain.Transaction, error)
	DeleteTransaction(context.Context, string, string, int64) error
	Transaction(context.Context, string, string) (domain.Transaction, error)
	Transactions(context.Context, string, domain.TransactionFilter) (domain.TransactionPage, error)
}

func (s *TransactionService) Get(ctx context.Context, userID, id string) (domain.Transaction, error) {
	return s.repository.Transaction(ctx, userID, id)
}

func (s *TransactionService) List(ctx context.Context, userID string, filter domain.TransactionFilter) (domain.TransactionPage, error) {
	return s.repository.Transactions(ctx, userID, filter)
}

type TransactionService struct{ repository TransactionRepository }

func NewTransactions(repository TransactionRepository) *TransactionService {
	return &TransactionService{repository: repository}
}

func (s *TransactionService) Create(ctx context.Context, userID, key string, input domain.TransactionInput) (domain.Transaction, bool, error) {
	if !domain.ValidID(userID) || !domain.ValidID(key) {
		return domain.Transaction{}, false, domain.ErrInvalid
	}
	if err := input.Validate(); err != nil {
		return domain.Transaction{}, false, fmt.Errorf("%w: %s", domain.ErrInvalid, err)
	}
	return s.repository.CreateTransaction(ctx, userID, key, input)
}

func (s *TransactionService) Replace(ctx context.Context, userID, id string, version int64, input domain.TransactionInput) (domain.Transaction, error) {
	if !domain.ValidID(userID) || !domain.ValidID(id) || version < 1 {
		return domain.Transaction{}, domain.ErrInvalid
	}
	if err := input.Validate(); err != nil {
		return domain.Transaction{}, fmt.Errorf("%w: %s", domain.ErrInvalid, err)
	}
	return s.repository.ReplaceTransaction(ctx, userID, id, version, input)
}

func (s *TransactionService) Delete(ctx context.Context, userID, id string, version int64) error {
	if !domain.ValidID(userID) || !domain.ValidID(id) || version < 1 {
		return domain.ErrInvalid
	}
	return s.repository.DeleteTransaction(ctx, userID, id, version)
}
