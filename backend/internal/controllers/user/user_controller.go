package user

import (
	"errors"
	"net/http"

	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/user"
)

type Controller struct {
	service   *service.UserService
	responses *httpx.Responder
}

func New(svc *service.UserService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) Me(w http.ResponseWriter, r *http.Request) {
	u, allowed, err := h.service.Profile(r.Context(), httpx.Actor(r).UserID)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"user":         u,
		"capabilities": map[string]bool{"automatic_capture": allowed},
	})
}

func (h *Controller) SetDisplayName(w http.ResponseWriter, r *http.Request) {
	var input struct {
		DisplayName string `json:"display_name"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}

	u, err := h.service.SetDisplayName(r.Context(), httpx.Actor(r).UserID, input.DisplayName)
	if errors.Is(err, domain.ErrInvalid) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_display_name", "Enter a display name between 1 and 80 characters without line breaks or control characters.")
		return
	}
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, u)
}
