package capture

import (
	"net/http"
	controller "expensetracker/internal/controllers/capture"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("POST /v1/capture-tests", handler.Test)
	router.HandleFunc("POST /v1/captures", handler.Create)
	router.HandleFunc("GET /v1/captures", handler.List)
	router.HandleFunc("GET /v1/captures/{id}", handler.Get)
}
