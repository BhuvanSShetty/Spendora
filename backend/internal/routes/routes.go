// Package routes assembles feature route packages. Authentication wraps the result
// in api.Server; individual feature registrations only bind paths to controllers.
package routes

import (
	"net/http"
	userscontroller "expensetracker/internal/controllers/user"
	usersroutes "expensetracker/internal/routes/user"
	categoriescontroller "expensetracker/internal/controllers/category"
	categoriesroutes "expensetracker/internal/routes/category"
	accountscontroller "expensetracker/internal/controllers/account"
	accountsroutes "expensetracker/internal/routes/account"
	capturecredentialscontroller "expensetracker/internal/controllers/capture_credential"
	capturecredentialsroutes "expensetracker/internal/routes/capture_credential"
	capturescontroller "expensetracker/internal/controllers/capture"
	capturesroutes "expensetracker/internal/routes/capture"
	transactionscontroller "expensetracker/internal/controllers/transaction"
	transactionsroutes "expensetracker/internal/routes/transaction"
	budgetscontroller "expensetracker/internal/controllers/budget"
	budgetsroutes "expensetracker/internal/routes/budget"
	dashboardcontroller "expensetracker/internal/controllers/dashboard"
	dashboardroutes "expensetracker/internal/routes/dashboard"
	loanscontroller "expensetracker/internal/controllers/loan"
	loansroutes "expensetracker/internal/routes/loan"
)

type Controllers struct {
	Users *userscontroller.Controller
	Categories *categoriescontroller.Controller
	Accounts *accountscontroller.Controller
	CaptureCredentials *capturecredentialscontroller.Controller
	Captures *capturescontroller.Controller
	Transactions *transactionscontroller.Controller
	Budgets *budgetscontroller.Controller
	Dashboard *dashboardcontroller.Controller
	Loans *loanscontroller.Controller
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
