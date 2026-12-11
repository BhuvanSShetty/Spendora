package budget

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/budget"
	"net/http"
)

type Controller struct {
	service   *service.BudgetService
	responses *httpx.Responder
}

func New(svc *service.BudgetService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) List(w http.ResponseWriter, r *http.Request) {
	month := r.URL.Query().Get("month")
	if !httpx.ValidMonth(month) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_month", "Supply month as YYYY-MM.")
		return
	}
	items, err := h.service.List(r.Context(), httpx.Actor(r).UserID, month)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Controller) Put(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "category_id")
	if !ok {
		return
	}
	month := r.PathValue("month")
	if !httpx.ValidMonth(month) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_month", "Use YYYY-MM.")
		return
	}
	var input struct {
		LimitMinor      *int64 `json:"limit_minor,string"`
		ExpectedVersion *int64 `json:"expected_version"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	if input.LimitMinor == nil || *input.LimitMinor < 0 || *input.LimitMinor > 1_000_000_000_000 || input.ExpectedVersion == nil || *input.ExpectedVersion < 0 {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_budget", "Supply a nonnegative integer-string limit and expected_version (0 to create).")
		return
	}
	b, err := h.service.Put(r.Context(), httpx.Actor(r).UserID, id, month, *input.LimitMinor, *input.ExpectedVersion)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, b)
}
