package httpx

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"expensetracker/internal/domain"
)

func DecodeTransactionCursor(value string) (domain.TransactionCursor, error) {
	var cursor domain.TransactionCursor
	if value == "" {
		return cursor, nil
	}
	if len(value) > 256 {
		return cursor, domain.ErrInvalid
	}
	data, err := base64.RawURLEncoding.DecodeString(value)
	if err != nil {
		return cursor, domain.ErrInvalid
	}
	if err = json.Unmarshal(data, &cursor); err != nil || !domain.ValidID(cursor.ID) {
		return cursor, domain.ErrInvalid
	}
	if _, err = time.Parse(time.DateOnly, cursor.Date); err != nil {
		return cursor, domain.ErrInvalid
	}
	return cursor, nil
}

func PathID(w http.ResponseWriter, r *http.Request, name string) (string, bool) {
	id := r.PathValue(name)
	if !domain.ValidID(id) {
		Error(w, http.StatusUnprocessableEntity, "invalid_id", name+" must be a UUID.")
		return "", false
	}
	return id, true
}

func RequestKey(w http.ResponseWriter, r *http.Request) (string, bool) {
	key := strings.ToLower(r.Header.Get("Idempotency-Key"))
	if !domain.ValidID(key) {
		Error(w, http.StatusUnprocessableEntity, "idempotency_key_required", "Supply a UUID Idempotency-Key header and retain it for retries.")
		return "", false
	}
	return key, true
}

func ExpectedVersion(w http.ResponseWriter, r *http.Request) (int64, bool) {
	value := r.Header.Get("If-Match")
	if value == "" {
		Error(w, http.StatusPreconditionRequired, "version_required", "Supply If-Match with the current quoted version.")
		return 0, false
	}
	if len(value) < 3 || value[0] != '"' || value[len(value)-1] != '"' {
		Error(w, http.StatusUnprocessableEntity, "invalid_version", "If-Match must contain a quoted positive integer.")
		return 0, false
	}
	n, err := strconv.ParseInt(value[1:len(value)-1], 10, 64)
	if err != nil || n <= 0 {
		Error(w, http.StatusUnprocessableEntity, "invalid_version", "If-Match must contain a quoted positive integer.")
		return 0, false
	}
	return n, true
}

func ValidMonth(month string) bool {
	_, err := time.Parse("2006-01", month)
	return err == nil && len(month) == 7
}
