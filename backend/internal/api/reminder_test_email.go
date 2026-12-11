package api

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"os"
	"strings"
	"time"

	"expensetracker/internal/httpx"
)

// sendTestReminder sends only to the verified email of the authenticated user.
// It does not create a scheduled delivery or modify reminder preferences.
func (s *Server) sendTestReminder(w http.ResponseWriter, r *http.Request) {
	user := httpx.Actor(r).UserID
	if !s.limiter.allow("reminder-test:"+user, time.Now(), 2) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "Please wait before sending another test email.")
		return
	}
	var email, verified, name string
	err := s.store.Pool.QueryRow(r.Context(), `SELECT COALESCE(l.email,''), COALESCE(p.verified_email,''), u.display_name FROM users u LEFT JOIN local_sign_in l ON l.user_id=u.id LEFT JOIN review_reminder_preferences p ON p.user_id=u.id WHERE u.id=$1`, user).Scan(&email, &verified, &name)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reminder_unavailable", "Could not load reminder settings.")
		return
	}
	if email == "" || email != verified {
		writeError(w, http.StatusForbidden, "email_unverified", "Verify your account email before sending a test.")
		return
	}
	baseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("APP_PUBLIC_URL")), "/")
	if baseURL == "" {
		writeError(w, http.StatusServiceUnavailable, "mail_unavailable", "Email delivery is not configured or temporarily unavailable.")
		return
	}
	items, unresolved, err := s.reminderReviewItems(r.Context(), user)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reminder_unavailable", "Could not load your review items for the test email.")
		return
	}
	text, html, err := renderReminderEmail(name, items, unresolved, baseURL+"/review", true)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "mail_unavailable", "Could not prepare the test email.")
		return
	}
	id := make([]byte, 16)
	if _, err = rand.Read(id); err != nil {
		writeError(w, http.StatusServiceUnavailable, "mail_unavailable", "Could not prepare the test email.")
		return
	}
	if err = sendReminderEmail(r.Context(), email, "Test: Your Spendora review reminder", text, html, "test/"+hex.EncodeToString(id)); err != nil {
		writeError(w, http.StatusServiceUnavailable, "mail_unavailable", "Could not send the test email. Check the email service configuration and try again.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "accepted"})
}
