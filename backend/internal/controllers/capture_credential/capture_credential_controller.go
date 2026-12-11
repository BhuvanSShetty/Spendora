package capturecredential

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/capture_credential"
	"net/http"
	"strings"
)

type Controller struct {
	service   *service.CaptureCredentialService
	responses *httpx.Responder
}

func New(svc *service.CaptureCredentialService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) List(w http.ResponseWriter, r *http.Request) {
	items, err := h.service.List(r.Context(), httpx.Actor(r).UserID)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Controller) Create(w http.ResponseWriter, r *http.Request) {
	if !httpx.RequireAccess(w, r, h.service, h.responses) {
		return
	}
	var input struct {
		Name          string `json:"name"`
		ExpiresInDays int    `json:"expires_in_days"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	if input.ExpiresInDays == 0 {
		input.ExpiresInDays = 365
	}
	if len(input.Name) < 1 || len(input.Name) > 80 || input.ExpiresInDays < 1 || input.ExpiresInDays > 365 {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_credential", "Supply a name and expiry between 1 and 365 days.")
		return
	}
	c, secret, err := h.service.Create(r.Context(), httpx.Actor(r).UserID, input.Name, input.ExpiresInDays)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{
		"credential": c,
		"token":      secret,
		"scope":      "capture:write",
		"notice":     "Save this token now. It will not be shown again.",
	})
}

func (h *Controller) Revoke(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	if err := h.service.Revoke(r.Context(), httpx.Actor(r).UserID, id); err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
