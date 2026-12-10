package api

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"os"
	"strings"
	"time"

	"expensetracker/internal/httpx"
)

func (s *Server) verificationHash(userID, code string) []byte {
	mac := hmac.New(sha256.New, []byte(s.sessionSigningKey()))
	mac.Write([]byte(userID + ":" + code))
	return mac.Sum(nil)
}

var sendReminderEmail = resendMail

func resendMail(ctx context.Context, recipient, subject, text, html, key string) error {
	apiKey, from := os.Getenv("RESEND_API_KEY"), os.Getenv("REMINDER_FROM_EMAIL")
	if apiKey == "" || from == "" {
		return fmt.Errorf("email delivery not configured")
	}
	message := map[string]any{"from": from, "to": []string{recipient}, "subject": subject, "text": text}
	if html != "" {
		message["html"] = html
	}
	body, err := json.Marshal(message)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.resend.com/emails", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", key)
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("email provider returned status %d", resp.StatusCode)
	}
	return nil
}

func (s *Server) sendReminderVerification(w http.ResponseWriter, r *http.Request) {
	user := httpx.Actor(r).UserID
	if len(s.sessionSigningKey()) < 32 {
		writeError(w, 503, "verification_unavailable", "Email verification is not configured.")
		return
	}
	if !s.limiter.allow("reminder-verify-send:"+user, time.Now(), 2) {
		writeError(w, 429, "rate_limited", "Please wait before requesting another code.")
		return
	}
	var email string
	err := s.store.Pool.QueryRow(r.Context(), `SELECT email FROM local_sign_in WHERE user_id=$1`, user).Scan(&email)
	if err != nil || email == "" {
		writeError(w, 422, "email_missing", "Your account does not have an email address.")
		return
	}
	n, err := rand.Int(rand.Reader, big.NewInt(100000000))
	if err != nil {
		writeError(w, 500, "verification_unavailable", "Could not create a verification code.")
		return
	}
	code := fmt.Sprintf("%08d", n.Int64())
	id := make([]byte, 16)
	if _, err = rand.Read(id); err != nil {
		writeError(w, 500, "verification_unavailable", "Could not create a verification code.")
		return
	}
	// Invalidate any earlier code before sending; only the latest code is accepted.
	_, err = s.store.Pool.Exec(r.Context(), `INSERT INTO review_reminder_preferences(user_id,verification_hash,verification_expires_at,last_verification_sent_at) VALUES($1,$2,now()+interval '15 minutes',now()) ON CONFLICT(user_id) DO UPDATE SET verification_hash=excluded.verification_hash,verification_expires_at=excluded.verification_expires_at,last_verification_sent_at=now(),updated_at=now()`, user, s.verificationHash(user, code))
	if err != nil {
		writeError(w, 503, "verification_unavailable", "Could not request verification.")
		return
	}
	if err = sendReminderEmail(r.Context(), email, "Your Spendora verification code", "Your Spendora email verification code is "+code+". It expires in 15 minutes. If you did not request it, ignore this email.", "", "verify/"+hex.EncodeToString(id)); err != nil {
		writeError(w, 503, "mail_unavailable", "Email delivery is not configured or temporarily unavailable.")
		return
	}
	writeJSON(w, 200, map[string]string{"status": "sent"})
}

func (s *Server) confirmReminderVerification(w http.ResponseWriter, r *http.Request) {
	user := httpx.Actor(r).UserID
	if len(s.sessionSigningKey()) < 32 {
		writeError(w, 503, "verification_unavailable", "Email verification is not configured.")
		return
	}
	if !s.limiter.allow("reminder-verify-confirm:"+user, time.Now(), 8) {
		writeError(w, 429, "rate_limited", "Too many attempts. Try again later.")
		return
	}
	var input struct {
		Code string `json:"code"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	input.Code = strings.TrimSpace(input.Code)
	if len(input.Code) != 8 {
		writeError(w, 422, "invalid_code", "Enter the eight-digit code.")
		return
	}
	result, err := s.store.Pool.Exec(r.Context(), `UPDATE review_reminder_preferences p SET verified_email=l.email,verification_hash=NULL,verification_expires_at=NULL,updated_at=now() FROM local_sign_in l WHERE p.user_id=$1 AND l.user_id=p.user_id AND p.verification_hash=$2 AND p.verification_expires_at>now()`, user, s.verificationHash(user, input.Code))
	if err != nil {
		writeError(w, 503, "verification_unavailable", "Could not verify the code.")
		return
	}
	if result.RowsAffected() != 1 {
		writeError(w, 422, "invalid_code", "The code is invalid or expired.")
		return
	}
	s.getReminderPreference(w, r)
}
