package domain

import (
	users "expensetracker/internal/models/user"
	categories "expensetracker/internal/models/category"
	accounts "expensetracker/internal/models/account"
	transactions "expensetracker/internal/models/transaction"
	captures "expensetracker/internal/models/capture"
	capturecredentials "expensetracker/internal/models/capture_credential"
	budgets "expensetracker/internal/models/budget"
	"expensetracker/internal/models/dashboard"
	jobs "expensetracker/internal/models/job"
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
