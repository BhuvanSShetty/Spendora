package capture

import (
	controller "expensetracker/internal/controllers/capture"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("POST /v1/capture-tests", handler.Test)
	router.HandleFunc("POST /v1/captures", handler.Create)
	router.HandleFunc("POST /v1/captures/{id}/remarks", handler.AddRemarks)
	router.HandleFunc("GET /v1/captures", handler.List)
	router.HandleFunc("GET /v1/captures/{id}", handler.Get)
	router.HandleFunc("GET /v1/captures/{id}/message", handler.Message)
	router.HandleFunc("POST /v1/captures/{id}/dismiss", handler.Dismiss)
}
