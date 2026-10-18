package budget

import (
	"net/http"
	controller "expensetracker/internal/controllers/budget"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/budgets", handler.List)
	router.HandleFunc("PUT /v1/budgets/{month}/{category_id}", handler.Put)
}
