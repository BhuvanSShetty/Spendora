package dashboard

import (
	"net/http"
	controller "expensetracker/internal/controllers/dashboard"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/dashboard", handler.Get)
}
