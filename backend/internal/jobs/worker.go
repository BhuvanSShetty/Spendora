// Package jobs contains asynchronous feature adapters. Handlers call services,
// never HTTP controllers. Delivery is at least once: handlers must be idempotent.
package jobs

import (
	"context"
	"errors"
	"log/slog"
	"sort"
	"time"

	"expensetracker/internal/domain"
)

type Queue interface {
	ClaimJob(context.Context, []string, time.Duration) (domain.Job, error)
	CompleteJob(context.Context, domain.Job) error
	RetryJob(context.Context, domain.Job, time.Duration) error
}

type Handler func(context.Context, domain.Job) error

type Worker struct {
	queue    Queue
	handlers map[string]Handler
	logger   *slog.Logger
}

func NewWorker(queue Queue, logger *slog.Logger) *Worker {
	return &Worker{queue: queue, handlers: map[string]Handler{}, logger: logger}
}

// Register is called during startup, before Run; registration is not concurrent.
func (w *Worker) Register(kind string, handler Handler) error {
	if kind == "" || handler == nil {
		return domain.ErrInvalid
	}
	if _, exists := w.handlers[kind]; exists {
		return domain.ErrConflict
	}
	w.handlers[kind] = handler
	return nil
}

func (w *Worker) Run(ctx context.Context) error {
	if len(w.handlers) == 0 {
		return errors.New("worker needs at least one registered feature handler")
	}
	for {
		if ctx.Err() != nil {
			return nil
		}
		worked, err := w.RunOnce(ctx)
		if err != nil && ctx.Err() == nil {
			w.logger.Error("job queue operation failed")
		}
		if worked && err == nil {
			continue
		}
		timer := time.NewTimer(time.Second)
		select {
		case <-ctx.Done():
			timer.Stop()
			return nil
		case <-timer.C:
		}
	}
}

func (w *Worker) RunOnce(ctx context.Context) (bool, error) {
	kinds := make([]string, 0, len(w.handlers))
	for kind := range w.handlers {
		kinds = append(kinds, kind)
	}
	sort.Strings(kinds)
	if len(kinds) == 0 {
		return false, domain.ErrInvalid
	}
	job, err := w.queue.ClaimJob(ctx, kinds, time.Minute)
	if errors.Is(err, domain.ErrNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	handlerCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	err = invoke(handlerCtx, w.handlers[job.Kind], job)
	cancel()
	ackCtx, ackCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer ackCancel()
	if err == nil {
		return true, w.queue.CompleteJob(ackCtx, job)
	}
	w.logger.Warn("job handler failed", "job_id", job.ID, "kind", job.Kind, "attempt", job.Attempts)
	backoff := time.Second << min(job.Attempts, 8)
	return true, w.queue.RetryJob(ackCtx, job, backoff)
}

func invoke(ctx context.Context, handler Handler, job domain.Job) (err error) {
	defer func() {
		if recover() != nil {
			err = errors.New("job handler panic")
		}
	}()
	if handler == nil {
		return errors.New("job handler not registered")
	}
	return handler(ctx, job)
}
