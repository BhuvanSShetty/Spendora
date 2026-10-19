package loan

import (
	"errors"
	"net/http"

	"expensetracker/internal/httpx"
	"expensetracker/internal/models/loan"
	service "expensetracker/internal/services/loan"
)

type Controller struct {
	service   *service.Service
	responses *httpx.Responder
}

func New(svc *service.Service, responses *httpx.Responder) *Controller {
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
	key, ok := httpx.RequestKey(w, r)
	if !ok {
		return
	}
	var input loan.Input
	if !httpx.Decode(w, r, &input) {
		return
	}
	if err := input.Validate(); err != nil {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_loan", err.Error())
		return
	}
	item, replay, err := h.service.Create(r.Context(), httpx.Actor(r).UserID, key, input)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	if replay {
		w.Header().Set("Idempotent-Replay", "true")
	}
	httpx.JSON(w, http.StatusCreated, item)
}

func (h *Controller) Repayments(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	items, err := h.service.Repayments(r.Context(), httpx.Actor(r).UserID, id)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Controller) Repay(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	key, ok := httpx.RequestKey(w, r)
	if !ok {
		return
	}
	var input loan.RepaymentInput
	if !httpx.Decode(w, r, &input) {
		return
	}
	if err := input.Validate(); err != nil {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_repayment", err.Error())
		return
	}
	item, replay, err := h.service.Repay(r.Context(), httpx.Actor(r).UserID, id, key, input)
	switch {
	case errors.Is(err, loan.ErrExceedsBalance):
		httpx.Error(w, http.StatusUnprocessableEntity, "repayment_exceeds_balance", "The repayment cannot exceed the outstanding balance.")
		return
	case errors.Is(err, loan.ErrBeforeLoan):
		httpx.Error(w, http.StatusUnprocessableEntity, "repayment_before_loan", "The repayment date cannot be before the loan date.")
		return
	case err != nil:
		h.responses.Fail(w, r, err)
		return
	}
	if replay {
		w.Header().Set("Idempotent-Replay", "true")
	}
	httpx.JSON(w, http.StatusCreated, item)
}
