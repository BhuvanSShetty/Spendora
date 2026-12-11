package transaction

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/transaction"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"expensetracker/internal/domain"
)

type Controller struct {
	service   *service.TransactionService
	responses *httpx.Responder
}

func New(svc *service.TransactionService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) Create(w http.ResponseWriter, r *http.Request) {
	key, ok := httpx.RequestKey(w, r)
	if !ok {
		return
	}
	var input domain.TransactionInput
	if !httpx.Decode(w, r, &input) {
		return
	}
	if err := input.Validate(); err != nil {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_transaction", err.Error())
		return
	}
	t, replay, err := h.service.Create(r.Context(), httpx.Actor(r).UserID, key, input)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	if replay {
		w.Header().Set("Idempotent-Replay", "true")
	}
	w.Header().Set("ETag", fmt.Sprintf("\"%d\"", t.Version))
	httpx.JSON(w, http.StatusCreated, t)
}

func (h *Controller) Get(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	t, err := h.service.Get(r.Context(), httpx.Actor(r).UserID, id)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.Header().Set("ETag", fmt.Sprintf("\"%d\"", t.Version))
	httpx.JSON(w, http.StatusOK, t)
}

func (h *Controller) Replace(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	version, ok := httpx.ExpectedVersion(w, r)
	if !ok {
		return
	}
	var input domain.TransactionInput
	if !httpx.Decode(w, r, &input) {
		return
	}
	if err := input.Validate(); err != nil {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_transaction", err.Error())
		return
	}
	t, err := h.service.Replace(r.Context(), httpx.Actor(r).UserID, id, version, input)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.Header().Set("ETag", fmt.Sprintf("\"%d\"", t.Version))
	httpx.JSON(w, http.StatusOK, t)
}

func (h *Controller) Delete(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	version, ok := httpx.ExpectedVersion(w, r)
	if !ok {
		return
	}
	if err := h.service.Delete(r.Context(), httpx.Actor(r).UserID, id, version); err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Controller) List(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	f := domain.TransactionFilter{
		From: q.Get("from"), To: q.Get("to"), CategoryID: q.Get("category_id"),
		ReviewStatus: q.Get("review_status"), Limit: 50,
	}
	for _, date := range []string{f.From, f.To} {
		if date != "" {
			if _, err := time.Parse(time.DateOnly, date); err != nil {
				httpx.Error(w, http.StatusUnprocessableEntity, "invalid_date", "Dates must use YYYY-MM-DD.")
				return
			}
		}
	}
	if f.From != "" && f.To != "" && f.From > f.To {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_range", "from must not follow to.")
		return
	}
	if f.CategoryID != "" && !domain.ValidID(f.CategoryID) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_category", "category_id must be a UUID.")
		return
	}
	if f.ReviewStatus != "" && f.ReviewStatus != "needs_review" && f.ReviewStatus != "confirmed" && f.ReviewStatus != "excluded" {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_status", "Invalid review_status.")
		return
	}
	if value := q.Get("limit"); value != "" {
		limit, err := strconv.Atoi(value)
		if err != nil || limit < 1 || limit > 100 {
			httpx.Error(w, http.StatusUnprocessableEntity, "invalid_limit", "limit must be between 1 and 100.")
			return
		}
		f.Limit = limit
	}
	var err error
	f.Cursor, err = httpx.DecodeTransactionCursor(q.Get("cursor"))
	if err != nil {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_cursor", "Invalid pagination cursor.")
		return
	}
	page, err := h.service.List(r.Context(), httpx.Actor(r).UserID, f)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, page)
}
