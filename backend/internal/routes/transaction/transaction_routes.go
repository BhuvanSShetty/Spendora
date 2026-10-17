package transaction

import (
	"net/http"
	controller "expensetracker/internal/controllers/transaction"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/transactions", handler.List)
	router.HandleFunc("POST /v1/transactions", handler.Create)
	router.HandleFunc("GET /v1/transactions/{id}", handler.Get)
	router.HandleFunc("PUT /v1/transactions/{id}", handler.Replace)
	router.HandleFunc("DELETE /v1/transactions/{id}", handler.Delete)
}
