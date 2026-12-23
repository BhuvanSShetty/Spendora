package user

import (
	controller "expensetracker/internal/controllers/user"
	"net/http"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/me", handler.Me)
	router.HandleFunc("PUT /v1/me/display-name", handler.SetDisplayName)
	router.HandleFunc("GET /v1/me/photo", handler.GetPhoto)
	router.HandleFunc("PUT /v1/me/photo", handler.PutPhoto)
	router.HandleFunc("DELETE /v1/me/photo", handler.DeletePhoto)
}
