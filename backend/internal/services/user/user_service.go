package user

import (
	"context"

	"expensetracker/internal/domain"
)

type UserRepository interface {
	User(context.Context, string) (domain.User, error)
	Identity(context.Context, string, string) (domain.User, error)
	CanCapture(context.Context, string) (bool, error)
}

type UserService struct { repository UserRepository }

func NewUsers(repository UserRepository) *UserService {
	return &UserService{repository: repository}
}

func (s *UserService) Identity(ctx context.Context, issuer, subject string) (domain.User, error) {
	if issuer == "" || subject == "" { return domain.User{}, domain.ErrInvalid }
	return s.repository.Identity(ctx, issuer, subject)
}

func (s *UserService) Profile(ctx context.Context, userID string) (domain.User, bool, error) {
	u, err := s.repository.User(ctx, userID)
	if err != nil { return u, false, err }
	allowed, err := s.repository.CanCapture(ctx, userID)
	return u, allowed, err
}
