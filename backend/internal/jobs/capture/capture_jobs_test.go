package capture

import (
	"bytes"
	"context"
	"errors"
	"testing"
	"time"

	"expensetracker/internal/domain"
	"expensetracker/internal/secure"
)

type fakeCaptureApplication struct {
	allowed   bool
	submitted int
}

func (a *fakeCaptureApplication) RequireAccess(context.Context, string) error {
	if !a.allowed {
		return domain.ErrForbidden
	}
	return nil
}
func (a *fakeCaptureApplication) Submit(context.Context, string, string, domain.CaptureInput) (domain.Capture, bool, error) {
	a.submitted++
	return domain.Capture{}, false, nil
}

type fakeEnqueuer struct {
	job    domain.Job
	writes int
}

func (q *fakeEnqueuer) EnqueueJob(_ context.Context, job domain.Job) (string, error) {
	q.job = job
	q.writes++
	return "job-id", nil
}

func TestCaptureJobsEncryptAndBindOwner(t *testing.T) {
	application := &fakeCaptureApplication{}
	queue := &fakeEnqueuer{}
	cipher, err := secure.NewCipher(bytes.Repeat([]byte{9}, 32))
	if err != nil {
		t.Fatal(err)
	}
	j := NewCaptureJobs(application, queue, cipher)
	userID := domain.NewID()
	input := domain.CaptureInput{ClientEventID: domain.NewID(), Sender: "BANK", Message: "Debited INR 450 at CAFE", MessageReceivedAt: time.Now().Add(-time.Minute)}
	if _, err = j.Enqueue(context.Background(), userID, "", input); !errors.Is(err, domain.ErrForbidden) || queue.writes != 0 {
		t.Fatal("unauthorised message was queued")
	}
	application.allowed = true
	if _, err = j.Enqueue(context.Background(), userID, "", input); err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(queue.job.Payload, []byte(input.Message)) {
		t.Fatal("job contains plaintext SMS")
	}
	if err = j.Handle(context.Background(), queue.job); err != nil || application.submitted != 1 {
		t.Fatal("job did not call capture service")
	}
	wrongOwner := queue.job
	wrongOwner.UserID = domain.NewID()
	if err = j.Handle(context.Background(), wrongOwner); err == nil {
		t.Fatal("job payload accepted under another owner")
	}
}
