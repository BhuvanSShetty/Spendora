package loan

import (
	"net/http"

	controller "expensetracker/internal/controllers/loan"
)

func Register(router *http.ServeMux, handler *controller.Controller) {
	router.HandleFunc("GET /v1/loans", handler.List)
	router.HandleFunc("POST /v1/loans", handler.Create)
	router.HandleFunc("GET /v1/loans/{id}/repayments", handler.Repayments)
	router.HandleFunc("POST /v1/loans/{id}/repayments", handler.Repay)
}
