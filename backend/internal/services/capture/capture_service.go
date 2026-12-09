// Package capture contains application rules independent of HTTP and PostgreSQL.
// Interfaces are defined by their consumer; SQL lives in feature repositories.
package capture

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"expensetracker/internal/domain"
	"expensetracker/internal/parser"
)

type CaptureRepository interface {
	CanCapture(context.Context, string) (bool, error)
	User(context.Context, string) (domain.User, error)
	Capture(context.Context, string, string, domain.CaptureInput, domain.PreparedCapture) (domain.Capture, bool, error)
	CaptureByID(context.Context, string, string) (domain.Capture, error)
	Captures(context.Context, string) ([]domain.Capture, error)
	AddCaptureRemarks(context.Context, string, string, string, string) error
}

func (s *CaptureService) Get(ctx context.Context, userID, id string) (domain.Capture, error) {
	return s.repository.CaptureByID(ctx, userID, id)
}

func (s *CaptureService) List(ctx context.Context, userID string) ([]domain.Capture, error) {
	return s.repository.Captures(ctx, userID)
}

type PayloadEncryptor interface {
	Encrypt([]byte, string) ([]byte, error)
}

type CaptureService struct {
	repository  CaptureRepository
	encryptor   PayloadEncryptor
	localAccess bool
}

func NewCapture(repository CaptureRepository, encryptor PayloadEncryptor) *CaptureService {
	return &CaptureService{repository: repository, encryptor: encryptor}
}

func (s *CaptureService) EnableLocalAccess() { s.localAccess = true }

func (s *CaptureService) RequireAccess(ctx context.Context, userID string) error {
	if s.localAccess {
		return nil
	}
	allowed, err := s.repository.CanCapture(ctx, userID)
	if err != nil {
		return err
	}
	if !allowed {
		return domain.ErrForbidden
	}
	return nil
}

func (s *CaptureService) Submit(ctx context.Context, userID, credentialID string, input domain.CaptureInput) (domain.Capture, bool, error) {
	if err := input.Validate(); err != nil {
		return domain.Capture{}, false, fmt.Errorf("%w: %s", domain.ErrInvalid, err)
	}
	if err := s.RequireAccess(ctx, userID); err != nil {
		return domain.Capture{}, false, err
	}
	u, err := s.repository.User(ctx, userID)
	if err != nil {
		return domain.Capture{}, false, err
	}
	location, err := time.LoadLocation(u.Timezone)
	if err != nil {
		return domain.Capture{}, false, err
	}
	result := parser.Parse(input, input.MessageReceivedAt.In(location).Format(time.DateOnly))
	payload, err := json.Marshal(input)
	if err != nil {
		return domain.Capture{}, false, err
	}
	encrypted, err := s.encryptor.Encrypt(payload, userID)
	if err != nil {
		return domain.Capture{}, false, err
	}
	source := "android_sms"
	if credentialID != "" {
		source = "ios_shortcut"
	}
	prepared := domain.PreparedCapture{
		Source: source, EncryptedPayload: encrypted, ParserVersion: parser.Version,
		Status: result.Status, Reason: result.Reason, Transaction: result.Transaction,
	}
	return s.repository.Capture(ctx, userID, credentialID, input, prepared)
}

func (s *CaptureService) AddRemarks(ctx context.Context, userID, credentialID, captureID, remarks string) error {
	if credentialID == "" {
		return domain.ErrForbidden
	}
	if err := s.RequireAccess(ctx, userID); err != nil {
		return err
	}
	return s.repository.AddCaptureRemarks(ctx, userID, credentialID, captureID, remarks)
}
