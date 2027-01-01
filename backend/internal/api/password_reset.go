package api

import (
	"context"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/http"
	"net/mail"
	"net/url"
	"os"
	"strings"
	"time"

	"expensetracker/internal/httpx"
	"github.com/jackc/pgx/v5"
)

// Reset links use the configured frontend origin, never the request's Host.
func passwordResetOrigin() string {
	u, err := url.Parse(strings.TrimSpace(os.Getenv("APP_PUBLIC_URL")))
	if err != nil || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return ""
	}
	if u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1")) {
		return ""
	}
	return u.Scheme + "://" + u.Host
}

func resetTokenHash(token string) ([]byte, bool) {
	raw, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(raw) != 32 || base64.RawURLEncoding.EncodeToString(raw) != token {
		return nil, false
	}
	digest := sha256.Sum256([]byte(token))
	return digest[:], true
}

func (s *Server) requestPasswordReset(w http.ResponseWriter, r *http.Request) {
	if !s.limiter.allow("password-reset-request", time.Now(), 30) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited", "Please try again in a minute.")
		return
	}
	var input struct {
		Email string `json:"email"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(input.Email))
	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email || len(email) > 254 {
		writeError(w, http.StatusUnprocessableEntity, "invalid_email", "Enter a valid email address.")
		return
	}
	origin := passwordResetOrigin()
	if origin == "" || os.Getenv("RESEND_API_KEY") == "" || os.Getenv("REMINDER_FROM_EMAIL") == "" {
		writeError(w, http.StatusServiceUnavailable, "mail_unavailable", "Password reset email is temporarily unavailable.")
		return
	}
	// Use the same response for unknown addresses and throttled requests.
	accepted := func() { writeJSON(w, http.StatusAccepted, map[string]string{"status": "accepted"}) }
	emailDigest := sha256.Sum256([]byte(email))
	if !s.limiter.allow("password-reset-email:"+hex.EncodeToString(emailDigest[:]), time.Now(), 2) {
		accepted()
		return
	}
	var userID string
	err = s.store.Pool.QueryRow(r.Context(), `SELECT user_id::text FROM local_sign_in WHERE email=$1`, email).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		accepted()
		return
	}
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	random := make([]byte, 32)
	if _, err = rand.Read(random); err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	token := base64.RawURLEncoding.EncodeToString(random)
	digest, _ := resetTokenHash(token)
	_, err = s.store.Pool.Exec(r.Context(), `INSERT INTO password_resets(user_id,token_hash,expires_at)
		VALUES($1,$2,now()+interval '30 minutes')
		ON CONFLICT(user_id) DO UPDATE SET token_hash=EXCLUDED.token_hash, expires_at=EXCLUDED.expires_at`,
		userID, digest)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	link := origin + "/reset-password#token=" + token
	body := "A password reset was requested for your Spendora account. Open this link to choose a new password. It expires in 30 minutes.\n\n" + link + "\n\nIf you did not request this, you can ignore this email."
	// Delivery happens after the response so provider latency does not reveal
	// whether an address is registered. The bounded context limits each send.
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := sendReminderEmail(ctx, email, "Reset your Spendora password", body, "", "password-reset/"+hex.EncodeToString(digest)); err != nil {
			s.logger.Warn("password reset email delivery failed")
		}
	}()
	accepted()
}

func (s *Server) resetPassword(w http.ResponseWriter, r *http.Request) {
	if !s.limiter.allow("password-reset-confirm", time.Now(), 30) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited", "Please try again in a minute.")
		return
	}
	var input struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	if len(input.Password) < 12 || len(input.Password) > 1024 {
		writeError(w, http.StatusUnprocessableEntity, "invalid_password", "Use a password of at least 12 characters.")
		return
	}
	digest, valid := resetTokenHash(input.Token)
	invalid := func() {
		writeError(w, http.StatusBadRequest, "invalid_reset", "This reset link is invalid or expired. Request a new one.")
	}
	if !valid {
		invalid()
		return
	}
	var exists bool
	err := s.store.Pool.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM password_resets WHERE token_hash=$1 AND expires_at>now())`, digest).Scan(&exists)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	if !exists {
		invalid()
		return
	}
	salt := make([]byte, 32)
	if _, err = rand.Read(salt); err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	derived, err := pbkdf2.Key(sha256.New, input.Password, salt, 600000, 32)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	ctx := r.Context()
	tx, err := s.store.Pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	defer tx.Rollback(ctx)
	var userID string
	err = tx.QueryRow(ctx, `DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING user_id::text`, digest).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		invalid()
		return
	}
	if err == nil {
		_, err = tx.Exec(ctx, `UPDATE local_sign_in SET salt=$2,password_hash=$3 WHERE user_id=$1`, userID, salt, derived)
	}
	if err == nil {
		_, err = tx.Exec(ctx, `DELETE FROM local_sessions WHERE user_id=$1`, userID)
	}
	if err == nil {
		err = tx.Commit(ctx)
	}
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "reset_unavailable", "Password reset is temporarily unavailable.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "reset"})
}
