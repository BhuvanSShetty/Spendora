package dashboard

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/dashboard"
	"net/http"
)

type Controller struct {
	service   *service.DashboardService
	responses *httpx.Responder
}

func New(svc *service.DashboardService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) Get(w http.ResponseWriter, r *http.Request) {
	month := r.URL.Query().Get("month")
	if !httpx.ValidMonth(month) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_month", "Supply month as YYYY-MM.")
		return
	}
	d, err := h.service.Get(r.Context(), httpx.Actor(r).UserID, month)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, d)
}
