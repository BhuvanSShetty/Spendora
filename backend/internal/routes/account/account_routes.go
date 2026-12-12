package account

import (
	controller "expensetracker/internal/controllers/account"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/accounts", handler.List)
	router.HandleFunc("POST /v1/accounts", handler.Create)
	router.HandleFunc("PUT /v1/accounts/{id}/reference", handler.SetReference)
}
