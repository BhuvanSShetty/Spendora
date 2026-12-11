package domain

import (
	accounts "expensetracker/internal/models/account"
	budgets "expensetracker/internal/models/budget"
	captures "expensetracker/internal/models/capture"
	capturecredentials "expensetracker/internal/models/capture_credential"
	categories "expensetracker/internal/models/category"
	"expensetracker/internal/models/dashboard"
	jobs "expensetracker/internal/models/job"
	transactions "expensetracker/internal/models/transaction"
	users "expensetracker/internal/models/user"
)

type User = users.User
type Category = categories.Category
type Account = accounts.Account
type CaptureCredential = capturecredentials.CaptureCredential
type TransactionInput = transactions.TransactionInput
type Transaction = transactions.Transaction
type TransactionCursor = transactions.TransactionCursor
type TransactionFilter = transactions.TransactionFilter
type TransactionPage = transactions.TransactionPage
type CaptureInput = captures.CaptureInput
type Capture = captures.Capture
type PreparedCapture = captures.PreparedCapture
type Budget = budgets.Budget
type Dashboard = dashboard.Dashboard
type CategoryTotal = dashboard.CategoryTotal
type Job = jobs.Job
