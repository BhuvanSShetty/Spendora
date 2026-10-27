package job

import "time"

// Job payloads contain encrypted application data and are never HTTP responses.
type Job struct {
	ID          string
	UserID      string
	Kind        string
	DedupeKey   string
	RequestHash []byte
	Payload     []byte
	RunAfter    time.Time
	Attempts    int
	MaxAttempts int
	LeaseToken  string
}
