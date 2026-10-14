package user

import (
	"net/http"
	controller "expensetracker/internal/controllers/user"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/me", handler.Me)
}
