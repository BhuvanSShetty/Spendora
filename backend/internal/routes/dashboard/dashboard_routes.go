package dashboard

import (
	controller "expensetracker/internal/controllers/dashboard"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/dashboard", handler.Get)
}
