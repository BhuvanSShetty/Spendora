package budget

import (
	"context"

	"expensetracker/internal/domain"
)

type BudgetRepository interface {
	Budgets(context.Context, string, string) ([]domain.Budget, error)
	PutBudget(context.Context, string, string, string, int64, int64) (domain.Budget, error)
}

type BudgetService struct{ repository BudgetRepository }

func NewBudgets(repository BudgetRepository) *BudgetService {
	return &BudgetService{repository: repository}
}

func (s *BudgetService) List(ctx context.Context, userID, month string) ([]domain.Budget, error) {
	if !domain.ValidMonth(month) {
		return nil, domain.ErrInvalid
	}
	return s.repository.Budgets(ctx, userID, month)
}

func (s *BudgetService) Put(ctx context.Context, userID, categoryID, month string, amount, version int64) (domain.Budget, error) {
	if !domain.ValidID(categoryID) || !domain.ValidMonth(month) || amount < 0 || amount > 1_000_000_000_000 || version < 0 {
		return domain.Budget{}, domain.ErrInvalid
	}
	return s.repository.PutBudget(ctx, userID, categoryID, month, amount, version)
}
