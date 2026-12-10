package capture

import (
	"context"
	"errors"
	"testing"
	"time"

	"expensetracker/internal/domain"
)

type fakeCaptureRepository struct {
	allowed  bool
	writes   int
	prepared domain.PreparedCapture
	err      error
}

func (f *fakeCaptureRepository) CanCapture(context.Context, string) (bool, error) {
	return f.allowed, nil
}
func (f *fakeCaptureRepository) User(context.Context, string) (domain.User, error) {
	return domain.User{Timezone: "Asia/Kolkata"}, nil
}
func (f *fakeCaptureRepository) CaptureByID(context.Context, string, string) (domain.Capture, error) {
	return domain.Capture{}, domain.ErrNotFound
}
func (f *fakeCaptureRepository) Captures(context.Context, string) ([]domain.Capture, error) {
	return nil, nil
}
func (f *fakeCaptureRepository) Capture(_ context.Context, _ string, _ string, input domain.CaptureInput, p domain.PreparedCapture) (domain.Capture, bool, error) {
	f.writes++
	f.prepared = p
	return domain.Capture{ClientEventID: input.ClientEventID, Status: p.Status}, false, f.err
}

func (f *fakeCaptureRepository) AddCaptureRemarks(context.Context, string, string, string, string) error {
	return nil
}

func (f *fakeCaptureRepository) CaptureMessage(context.Context, string, string) ([]byte, error) {
	return nil, domain.ErrNotFound
}
func (f *fakeCaptureRepository) DismissCapture(context.Context, string, string) error {
	return domain.ErrNotFound
}

type fakeEncryptor struct{}

func (fakeEncryptor) Encrypt([]byte, string) ([]byte, error) { return []byte("encrypted"), nil }
func (fakeEncryptor) Decrypt([]byte, string) ([]byte, error) { return nil, nil }

func TestCaptureAccessAndTimezone(t *testing.T) {
	repo := &fakeCaptureRepository{}
	svc := NewCapture(repo, fakeEncryptor{})
	input := domain.CaptureInput{ClientEventID: domain.NewID(), Sender: "BANK", Message: "Debited INR 450 at CAFE", MessageReceivedAt: time.Date(2025, 1, 1, 19, 0, 0, 0, time.UTC)}
	if err := svc.RequireAccess(context.Background(), ""); !errors.Is(err, domain.ErrForbidden) {
		t.Fatal("anonymous access was allowed")
	}
	if _, _, err := svc.Submit(context.Background(), domain.NewID(), domain.NewID(), input); err != nil {
		t.Fatal(err)
	}
	if repo.prepared.Source != "ios_shortcut" || repo.prepared.Transaction.TransactionDate != "2025-01-02" {
		t.Fatal("source or timezone conversion incorrect")
	}
	if string(repo.prepared.EncryptedPayload) != "encrypted" {
		t.Fatal("unencrypted payload passed to repository")
	}
}

func TestCapturePersistenceFailureIsNotAcknowledged(t *testing.T) {
	repo := &fakeCaptureRepository{allowed: true, err: errors.New("database unavailable")}
	svc := NewCapture(repo, fakeEncryptor{})
	input := domain.CaptureInput{ClientEventID: domain.NewID(), Sender: "BANK", Message: "Debited INR 450", MessageReceivedAt: time.Now().Add(-time.Minute)}
	if _, _, err := svc.Submit(context.Background(), domain.NewID(), "", input); err == nil {
		t.Fatal("failed persistence acknowledged as successful")
	}
}
