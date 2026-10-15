package account

import (
	"net/http"
	controller "expensetracker/internal/controllers/account"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/accounts", handler.List)
	router.HandleFunc("POST /v1/accounts", handler.Create)
}
