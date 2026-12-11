package category

import (
	controller "expensetracker/internal/controllers/category"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/categories", handler.List)
	router.HandleFunc("POST /v1/categories", handler.Create)
	router.HandleFunc("DELETE /v1/categories/{id}", handler.Delete)
	router.HandleFunc("PUT /v1/categories/{id}/name", handler.Rename)
	router.HandleFunc("PUT /v1/categories/{id}/color", handler.SetColor)
}
