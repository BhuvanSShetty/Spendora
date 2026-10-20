package dashboard

type Dashboard struct {
	Month            string          `json:"month"`
	Currency         string          `json:"currency"`
	ExpenseMinor     string          `json:"expense_minor"`
	RefundMinor      string          `json:"refund_minor"`
	NetSpendingMinor string          `json:"net_spending_minor"`
	BudgetMinor      string          `json:"budget_minor"`
	RemainingMinor   string          `json:"remaining_minor"`
	NeedsReview      int64           `json:"needs_review"`
	Categories       []CategoryTotal `json:"categories"`
}

type CategoryTotal struct {
	CategoryID       *string `json:"category_id"`
	Name             string  `json:"name"`
	NetSpendingMinor string  `json:"net_spending_minor"`
}
