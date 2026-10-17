package transaction

type TransactionCursor struct {
	Date string `json:"date"`
	ID   string `json:"id"`
}

type TransactionFilter struct {
	From         string
	To           string
	CategoryID   string
	ReviewStatus string
	Cursor       TransactionCursor
	Limit        int
}

type TransactionPage struct {
	Items      []Transaction `json:"items"`
	NextCursor string        `json:"next_cursor,omitempty"`
}
