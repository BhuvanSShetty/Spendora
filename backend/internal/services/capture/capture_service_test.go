package capture

import (
	"context"
	"errors"
	"testing"
	"time"

	"expensetracker/internal/domain"
)

type fakeCaptureRepository struct {
	allowed   bool
	writes    int
	userReads int
	prepared  domain.PreparedCapture
	err       error
}

func (f *fakeCaptureRepository) CanCapture(context.Context, string) (bool, error) {
	return f.allowed, nil
}
func (f *fakeCaptureRepository) User(context.Context, string) (domain.User, error) {
	f.userReads++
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

func TestIgnoredCaptureIsPersistedWithoutEncryptedPayload(t *testing.T) {
	repo := &fakeCaptureRepository{}
	svc := NewCapture(repo, fakeEncryptor{})
	input := domain.CaptureInput{
		ClientEventID:     domain.NewID(),
		Sender:            "BANK",
		Message:           "Your OTP 123456 for purchase INR 450",
		MessageReceivedAt: time.Now().Add(-time.Minute),
	}

	got, replay, err := svc.Submit(context.Background(), domain.NewID(), "", input)
	if err != nil {
		t.Fatal(err)
	}
	if replay || got.Status != "ignored" || got.ClientEventID != input.ClientEventID {
		t.Fatalf("unexpected ignored capture: %+v, replay=%v", got, replay)
	}
	if repo.userReads != 1 || repo.writes != 1 {
		t.Fatalf("ignored capture was not persisted: user reads=%d writes=%d", repo.userReads, repo.writes)
	}
	if repo.prepared.Status != "ignored" || repo.prepared.Reason != "non_transaction_or_unsuccessful" || repo.prepared.EncryptedPayload != nil {
		t.Fatalf("unexpected persisted ignored-capture data: %+v", repo.prepared)
	}
}
