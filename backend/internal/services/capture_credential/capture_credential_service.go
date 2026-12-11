package capturecredential

import (
	"context"
	"strings"

	"expensetracker/internal/domain"
)

type CaptureCredentialRepository interface {
	Credentials(context.Context, string) ([]domain.CaptureCredential, error)
	CreateCredential(context.Context, string, string, int) (domain.CaptureCredential, string, error)
	RevokeCredential(context.Context, string, string) error
}

type CaptureAccess interface {
	RequireAccess(context.Context, string) error
}

type CaptureCredentialService struct {
	repository CaptureCredentialRepository
	access     CaptureAccess
}

func NewCaptureCredentials(repository CaptureCredentialRepository, access CaptureAccess) *CaptureCredentialService {
	return &CaptureCredentialService{repository: repository, access: access}
}

func (s *CaptureCredentialService) List(ctx context.Context, userID string) ([]domain.CaptureCredential, error) {
	return s.repository.Credentials(ctx, userID)
}

func (s *CaptureCredentialService) Create(ctx context.Context, userID, name string, days int) (domain.CaptureCredential, string, error) {
	if err := s.access.RequireAccess(ctx, userID); err != nil {
		return domain.CaptureCredential{}, "", err
	}
	name = strings.TrimSpace(name)
	if days == 0 {
		days = 365
	}
	if len(name) < 1 || len(name) > 80 || days < 1 || days > 365 {
		return domain.CaptureCredential{}, "", domain.ErrInvalid
	}
	return s.repository.CreateCredential(ctx, userID, name, days)
}

func (s *CaptureCredentialService) Revoke(ctx context.Context, userID, id string) error {
	if !domain.ValidID(id) {
		return domain.ErrInvalid
	}
	return s.repository.RevokeCredential(ctx, userID, id)
}

func (s *CaptureCredentialService) RequireAccess(ctx context.Context, userID string) error {
	return s.access.RequireAccess(ctx, userID)
}
