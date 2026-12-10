package capture

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/capture"
	"net/http"
	"strings"
	"unicode/utf8"

	"expensetracker/internal/domain"
)

type Controller struct {
	service   *service.CaptureService
	responses *httpx.Responder
}

func New(svc *service.CaptureService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) Test(w http.ResponseWriter, r *http.Request) {
	if !httpx.RequireAccess(w, r, h.service, h.responses) {
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{
		"status": "connected", "message": "Your capture connection is working.",
	})
}

func (h *Controller) Create(w http.ResponseWriter, r *http.Request) {
	if !httpx.RequireAccess(w, r, h.service, h.responses) {
		return
	}
	key, ok := httpx.RequestKey(w, r)
	if !ok {
		return
	}
	var input domain.CaptureInput
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.ClientEventID = strings.ToLower(input.ClientEventID)
	if err := input.Validate(); err != nil {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_capture", err.Error())
		return
	}
	if key != input.ClientEventID {
		httpx.Error(w, http.StatusUnprocessableEntity, "event_key_mismatch", "Idempotency-Key must equal client_event_id.")
		return
	}
	p := httpx.Actor(r)
	c, replay, err := h.service.Submit(r.Context(), p.UserID, p.CredentialID, input)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	if replay {
		w.Header().Set("Idempotent-Replay", "true")
	}
	httpx.JSON(w, http.StatusCreated, c)
}

func (h *Controller) List(w http.ResponseWriter, r *http.Request) {
	items, err := h.service.List(r.Context(), httpx.Actor(r).UserID)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Controller) Get(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	c, err := h.service.Get(r.Context(), httpx.Actor(r).UserID, id)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, c)
}

// AddRemarks changes only the captured transaction's remarks. It does not
// confirm the transaction or disclose its contents to the capture key.
func (h *Controller) AddRemarks(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	var input struct {
		Remarks string `json:"remarks"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.Remarks = strings.TrimSpace(input.Remarks)
	if utf8.RuneCountInString(input.Remarks) > 2000 {
		httpx.Error(w, 422, "invalid_remarks", "Remarks must be at most 2000 characters.")
		return
	}
	p := httpx.Actor(r)
	if err := h.service.AddRemarks(r.Context(), p.UserID, p.CredentialID, id, input.Remarks); err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "needs_review"})
}

// Message is available only to the signed-in account, not capture credentials.
func (h *Controller) Message(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	input, err := h.service.Message(r.Context(), httpx.Actor(r).UserID, id)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, map[string]any{"sender": input.Sender, "message": input.Message, "message_received_at": input.MessageReceivedAt})
}

func (h *Controller) Dismiss(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	if err := h.service.Dismiss(r.Context(), httpx.Actor(r).UserID, id); err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
