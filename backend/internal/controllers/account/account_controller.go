package account

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/account"
	"net/http"
	"strings"

	"expensetracker/internal/domain"
)

type Controller struct {
	service   *service.AccountService
	responses *httpx.Responder
}

func New(svc *service.AccountService, responses *httpx.Responder) *Controller {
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
	var input struct {
		Name            string `json:"name"`
		Kind            string `json:"kind"`
		MaskedReference string `json:"masked_reference"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	validKind := input.Kind == "bank" || input.Kind == "credit_card" || input.Kind == "cash" || input.Kind == "unknown"
	if len(input.Name) < 1 || len(input.Name) > 100 || !validKind || len(input.MaskedReference) > 32 {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_account", "Supply a name, valid account kind, and a short masked reference.")
		return
	}
	a, err := h.service.Create(r.Context(), httpx.Actor(r).UserID, domain.Account{
		Name: input.Name, Kind: input.Kind, MaskedReference: input.MaskedReference,
	})
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, a)
}

func (h *Controller) SetReference(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	var input struct {
		Reference string `json:"masked_reference"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	a, err := h.service.SetReference(r.Context(), httpx.Actor(r).UserID, id, input.Reference)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, a)
}
