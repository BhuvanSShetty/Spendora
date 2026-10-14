package user

import (
	"net/http"
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/user"
)

type Controller struct {
	service *service.UserService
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
		"user": u,
		"capabilities": map[string]bool{"automatic_capture": allowed},
	})
}
