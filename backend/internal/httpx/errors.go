package httpx

import (
	"context"
	"errors"
	"expensetracker/internal/domain"
	"log/slog"
	"net/http"
)

type Responder struct{ logger *slog.Logger }

func NewResponder(logger *slog.Logger) *Responder {
	if logger == nil {
		logger = slog.Default()
	}
	return &Responder{logger: logger}
}

func (s *Responder) Fail(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, domain.ErrNotFound):
		Error(w, 404, "not_found", "Resource not found.")
	case errors.Is(err, domain.ErrConflict):
		Error(w, 409, "conflict", "Version or idempotency key conflicts with an existing record.")
	case errors.Is(err, domain.ErrInvalid):
		Error(w, 422, "invalid_reference", "Invalid input or account/category reference.")
	case errors.Is(err, domain.ErrForbidden):
		Error(w, 403, "capture_unavailable", "An active capture entitlement is required.")
	default:
		// No driver errors, request bodies, DSNs, credentials, or raw SMS in logs.
		s.logger.Error("request failed", "request_id", w.Header().Get("X-Request-ID"), "method", r.Method, "path", r.URL.Path, "error_type", "internal")
		Error(w, 500, "internal_error", "The request could not be completed.")
	}
}

type AccessChecker interface {
	RequireAccess(context.Context, string) error
}

func RequireAccess(w http.ResponseWriter, r *http.Request, access AccessChecker, responses *Responder) bool {
	if err := access.RequireAccess(r.Context(), Actor(r).UserID); err != nil {
		responses.Fail(w, r, err)
		return false
	}
	return true
}
