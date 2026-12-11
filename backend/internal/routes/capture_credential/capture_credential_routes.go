package capturecredential

import (
	controller "expensetracker/internal/controllers/capture_credential"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/capture-credentials", handler.List)
	router.HandleFunc("POST /v1/capture-credentials", handler.Create)
	router.HandleFunc("DELETE /v1/capture-credentials/{id}", handler.Revoke)
}
