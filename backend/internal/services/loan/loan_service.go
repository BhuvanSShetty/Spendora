package loan

import (
	"context"

	"expensetracker/internal/models/loan"
)

type Repository interface {
	Loans(context.Context, string) ([]loan.Loan, error)
	CreateLoan(context.Context, string, string, loan.Input) (loan.Loan, bool, error)
	LoanRepayments(context.Context, string, string) ([]loan.Repayment, error)
	CreateRepayment(context.Context, string, string, string, loan.RepaymentInput) (loan.Loan, bool, error)
}

type Service struct {
	repo Repository
}

func New(repo Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) List(ctx context.Context, userID string) ([]loan.Loan, error) {
	return s.repo.Loans(ctx, userID)
}

func (s *Service) Create(ctx context.Context, userID, key string, input loan.Input) (loan.Loan, bool, error) {
	if err := input.Validate(); err != nil {
		return loan.Loan{}, false, err
	}
	return s.repo.CreateLoan(ctx, userID, key, input)
}

func (s *Service) Repayments(ctx context.Context, userID, id string) ([]loan.Repayment, error) {
	return s.repo.LoanRepayments(ctx, userID, id)
}

func (s *Service) Repay(ctx context.Context, userID, id, key string, input loan.RepaymentInput) (loan.Loan, bool, error) {
	if err := input.Validate(); err != nil {
		return loan.Loan{}, false, err
	}
	return s.repo.CreateRepayment(ctx, userID, id, key, input)
}
