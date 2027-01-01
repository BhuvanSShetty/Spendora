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
	User(context.Context, string) (domain.User, error)
	Capture(context.Context, string, string, domain.CaptureInput, domain.PreparedCapture) (domain.Capture, bool, error)
	CaptureByID(context.Context, string, string) (domain.Capture, error)
	Captures(context.Context, string) ([]domain.Capture, error)
	AddCaptureRemarks(context.Context, string, string, string, string) error
	CaptureMessage(context.Context, string, string) ([]byte, error)
	DismissCapture(context.Context, string, string) error
}

func (s *CaptureService) Get(ctx context.Context, userID, id string) (domain.Capture, error) {
	return s.repository.CaptureByID(ctx, userID, id)
}

func (s *CaptureService) List(ctx context.Context, userID string) ([]domain.Capture, error) {
	return s.repository.Captures(ctx, userID)
}

type PayloadEncryptor interface {
	Encrypt([]byte, string) ([]byte, error)
	Decrypt([]byte, string) ([]byte, error)
}

type CaptureService struct {
	repository CaptureRepository
	encryptor  PayloadEncryptor
}

func NewCapture(repository CaptureRepository, encryptor PayloadEncryptor) *CaptureService {
	return &CaptureService{repository: repository, encryptor: encryptor}
}

// Capture is available to every authenticated account. Credentials remain scoped
// to their owner and are checked separately by authentication and repositories.
func (s *CaptureService) RequireAccess(_ context.Context, userID string) error {
	if userID == "" {
		return domain.ErrForbidden
	}
	return nil
}

func (s *CaptureService) Submit(ctx context.Context, userID, credentialID string, input domain.CaptureInput) (domain.Capture, bool, error) {
	return s.submit(ctx, userID, credentialID, "", input)
}

// SubmitGmail accepts only messages selected by the Gmail integration.
func (s *CaptureService) SubmitGmail(ctx context.Context, userID string, input domain.CaptureInput) (domain.Capture, bool, error) {
	return s.submit(ctx, userID, "", "gmail", input)
}

func (s *CaptureService) submit(ctx context.Context, userID, credentialID, source string, input domain.CaptureInput) (domain.Capture, bool, error) {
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
	var encrypted []byte
	if result.Status != "ignored" {
		payload, err := json.Marshal(input)
		if err != nil {
			return domain.Capture{}, false, err
		}
		encrypted, err = s.encryptor.Encrypt(payload, userID)
		if err != nil {
			return domain.Capture{}, false, err
		}
	}
	if source == "" {
		source = "android_sms"
		if credentialID != "" {
			source = "ios_shortcut"
		}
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

func (s *CaptureService) Message(ctx context.Context, userID, id string) (domain.CaptureInput, error) {
	var input domain.CaptureInput
	encrypted, err := s.repository.CaptureMessage(ctx, userID, id)
	if err != nil {
		return input, err
	}
	plain, err := s.encryptor.Decrypt(encrypted, userID)
	if err != nil {
		return input, err
	}
	err = json.Unmarshal(plain, &input)
	return input, err
}

func (s *CaptureService) Dismiss(ctx context.Context, userID, id string) error {
	return s.repository.DismissCapture(ctx, userID, id)
}
