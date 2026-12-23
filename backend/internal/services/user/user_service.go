package user

import (
	"context"
	"strings"
	"unicode"
	"unicode/utf8"

	"expensetracker/internal/domain"
)

type UserRepository interface {
	User(context.Context, string) (domain.User, error)
	SetDisplayName(context.Context, string, string) (domain.User, error)
	Identity(context.Context, string, string) (domain.User, error)
	PhotoKey(context.Context, string) (string, error)
	SwapPhotoKey(context.Context, string, string) (string, int64, error)
}

type UserService struct {
	repository UserRepository
	photos     PhotoStorage
}

func NewUsers(repository UserRepository, photos ...PhotoStorage) *UserService {
	service := &UserService{repository: repository}
	if len(photos) > 0 {
		service.photos = photos[0]
	}
	return service
}

func (s *UserService) Identity(ctx context.Context, issuer, subject string) (domain.User, error) {
	if issuer == "" || subject == "" {
		return domain.User{}, domain.ErrInvalid
	}
	return s.repository.Identity(ctx, issuer, subject)
}

func (s *UserService) Profile(ctx context.Context, userID string) (domain.User, bool, error) {
	u, err := s.repository.User(ctx, userID)
	if err != nil {
		return u, false, err
	}
	return u, true, nil
}

func (s *UserService) SetDisplayName(ctx context.Context, userID, name string) (domain.User, error) {
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > 80 ||
		strings.ContainsFunc(name, func(r rune) bool { return unicode.IsControl(r) || r == '\u2028' || r == '\u2029' }) {
		return domain.User{}, domain.ErrInvalid
	}
	return s.repository.SetDisplayName(ctx, userID, name)
}
