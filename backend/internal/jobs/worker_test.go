package jobs

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
	"time"

	"expensetracker/internal/domain"
)

type fakeQueue struct {
	job       domain.Job
	completed bool
	retried   bool
	delay     time.Duration
}

func (q *fakeQueue) ClaimJob(context.Context, []string, time.Duration) (domain.Job, error) {
	return q.job, nil
}
func (q *fakeQueue) CompleteJob(context.Context, domain.Job) error {
	q.completed = true
	return nil
}
func (q *fakeQueue) RetryJob(_ context.Context, _ domain.Job, delay time.Duration) error {
	q.retried = true
	q.delay = delay
	return nil
}

func TestWorkerAcknowledgementAndRetries(t *testing.T) {
	for _, tc := range []struct {
		name    string
		handler Handler
		retry   bool
	}{
		{"success", func(context.Context, domain.Job) error { return nil }, false},
		{"failure", func(context.Context, domain.Job) error { return errors.New("temporary failure") }, true},
		{"panic", func(context.Context, domain.Job) error { panic("failure") }, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			q := &fakeQueue{job: domain.Job{ID: domain.NewID(), Kind: "feature.task", Attempts: 1}}
			w := NewWorker(q, slog.New(slog.NewTextHandler(io.Discard, nil)))
			if err := w.Register("feature.task", tc.handler); err != nil {
				t.Fatal(err)
			}
			if worked, err := w.RunOnce(context.Background()); err != nil || !worked {
				t.Fatalf("worked=%v err=%v", worked, err)
			}
			if q.retried != tc.retry || q.completed == tc.retry {
				t.Fatal("job acknowledged incorrectly")
			}
			if tc.retry && q.delay != 2*time.Second {
				t.Fatal("retry backoff incorrect")
			}
		})
	}
}

func TestWorkerRejectsDuplicateRegistration(t *testing.T) {
	w := NewWorker(&fakeQueue{}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	handler := func(context.Context, domain.Job) error { return nil }
	if err := w.Register("feature.task", handler); err != nil {
		t.Fatal(err)
	}
	if err := w.Register("feature.task", handler); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("duplicate handler replaced silently")
	}
}
