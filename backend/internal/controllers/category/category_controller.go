package category

import (
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/category"
	"net/http"
	"regexp"
	"strings"

	"expensetracker/internal/domain"
)

type Controller struct {
	service   *service.CategoryService
	responses *httpx.Responder
}

func New(svc *service.CategoryService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

var colorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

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
		Name  string `json:"name"`
		Kind  string `json:"kind"`
		Color string `json:"color"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	if input.Color == "" {
		input.Color = "#0F766E"
	}
	if len(input.Name) < 1 || len(input.Name) > 80 ||
		(input.Kind != "expense" && input.Kind != "income") || !colorPattern.MatchString(input.Color) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_category", "Supply a name, expense/income kind, and #RRGGBB color.")
		return
	}
	c, err := h.service.Create(r.Context(), httpx.Actor(r).UserID, domain.Category{
		Name: input.Name, Kind: input.Kind, Color: input.Color,
	})
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, c)
}

func (h *Controller) Rename(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	var input struct {
		Name string `json:"name"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	if len(input.Name) < 1 || len(input.Name) > 80 {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_category_name", "Supply a name between 1 and 80 characters.")
		return
	}
	c, err := h.service.Rename(r.Context(), httpx.Actor(r).UserID, id, input.Name)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, c)
}

func (h *Controller) SetColor(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	var input struct {
		Color string `json:"color"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	if !colorPattern.MatchString(input.Color) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_category_color", "Supply a #RRGGBB color.")
		return
	}
	c, err := h.service.SetColor(r.Context(), httpx.Actor(r).UserID, id, input.Color)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, c)
}

// Delete removes the category while preserving its transaction records.
func (h *Controller) Delete(w http.ResponseWriter, r *http.Request) {
	id, ok := httpx.PathID(w, r, "id")
	if !ok {
		return
	}
	if err := h.service.Delete(r.Context(), httpx.Actor(r).UserID, id); err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
