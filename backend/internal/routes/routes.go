// Package routes assembles feature route packages. Authentication wraps the result
// in api.Server; individual feature registrations only bind paths to controllers.
package routes

import (
	accountscontroller "expensetracker/internal/controllers/account"
	budgetscontroller "expensetracker/internal/controllers/budget"
	capturescontroller "expensetracker/internal/controllers/capture"
	capturecredentialscontroller "expensetracker/internal/controllers/capture_credential"
	categoriescontroller "expensetracker/internal/controllers/category"
	dashboardcontroller "expensetracker/internal/controllers/dashboard"
	loanscontroller "expensetracker/internal/controllers/loan"
	transactionscontroller "expensetracker/internal/controllers/transaction"
	userscontroller "expensetracker/internal/controllers/user"
	accountsroutes "expensetracker/internal/routes/account"
	budgetsroutes "expensetracker/internal/routes/budget"
	capturesroutes "expensetracker/internal/routes/capture"
	capturecredentialsroutes "expensetracker/internal/routes/capture_credential"
	categoriesroutes "expensetracker/internal/routes/category"
	dashboardroutes "expensetracker/internal/routes/dashboard"
	loansroutes "expensetracker/internal/routes/loan"
	transactionsroutes "expensetracker/internal/routes/transaction"
	usersroutes "expensetracker/internal/routes/user"
	"net/http"
)

type Controllers struct {
	Users              *userscontroller.Controller
	Categories         *categoriescontroller.Controller
	Accounts           *accountscontroller.Controller
	CaptureCredentials *capturecredentialscontroller.Controller
	Captures           *capturescontroller.Controller
	Transactions       *transactionscontroller.Controller
	Budgets            *budgetscontroller.Controller
	Dashboard          *dashboardcontroller.Controller
	Loans              *loanscontroller.Controller
}

func New(handlers Controllers) http.Handler {
	router := http.NewServeMux()
	usersroutes.Register(router, handlers.Users)
	categoriesroutes.Register(router, handlers.Categories)
	accountsroutes.Register(router, handlers.Accounts)
	capturecredentialsroutes.Register(router, handlers.CaptureCredentials)
	capturesroutes.Register(router, handlers.Captures)
	transactionsroutes.Register(router, handlers.Transactions)
	budgetsroutes.Register(router, handlers.Budgets)
	dashboardroutes.Register(router, handlers.Dashboard)
	loansroutes.Register(router, handlers.Loans)
	return router
}
