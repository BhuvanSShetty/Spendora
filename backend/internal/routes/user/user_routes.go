package user

import (
	controller "expensetracker/internal/controllers/user"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/me", handler.Me)
	router.HandleFunc("PUT /v1/me/display-name", handler.SetDisplayName)
}
