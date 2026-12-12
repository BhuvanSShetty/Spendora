package account

import (
	"context"
	"regexp"
	"strings"

	"expensetracker/internal/domain"
)

type AccountRepository interface {
	Accounts(context.Context, string) ([]domain.Account, error)
	CreateAccount(context.Context, string, domain.Account) (domain.Account, error)
	SetAccountReference(context.Context, string, string, string) (domain.Account, error)
}

type AccountService struct{ repository AccountRepository }

func NewAccounts(repository AccountRepository) *AccountService {
	return &AccountService{repository: repository}
}

func (s *AccountService) List(ctx context.Context, userID string) ([]domain.Account, error) {
	return s.repository.Accounts(ctx, userID)
}

func (s *AccountService) Create(ctx context.Context, userID string, input domain.Account) (domain.Account, error) {
	input.Name = strings.TrimSpace(input.Name)
	validKind := input.Kind == "bank" || input.Kind == "credit_card" || input.Kind == "cash" || input.Kind == "unknown"
	if len(input.Name) < 1 || len(input.Name) > 100 || !validKind || len(input.MaskedReference) > 32 {
		return domain.Account{}, domain.ErrInvalid
	}
	return s.repository.CreateAccount(ctx, userID, input)
}

var lastFourPattern = regexp.MustCompile(`^[0-9]{4}$`)

func (s *AccountService) SetReference(ctx context.Context, userID, id, reference string) (domain.Account, error) {
	if reference != "" && !lastFourPattern.MatchString(reference) {
		return domain.Account{}, domain.ErrInvalid
	}
	return s.repository.SetAccountReference(ctx, userID, id, reference)
}
