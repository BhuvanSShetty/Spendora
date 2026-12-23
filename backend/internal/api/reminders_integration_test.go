//go:build integration

package api

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"os"
	"strings"
	"testing"
	"time"

	"expensetracker/internal/config"
	"expensetracker/internal/database"
	"expensetracker/internal/domain"
	store "expensetracker/internal/repositories"
	"expensetracker/internal/secure"
)

func TestReviewReminderScheduler(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" || !strings.Contains(dsn, "_test") {
		t.Fatal("isolated test database required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, dsn, "local")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err = database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	db := store.New(pool)
	u, err := db.Identity(ctx, "reminder-test", domain.NewID())
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(context.Background(), `DELETE FROM users WHERE id=$1`, u.ID)
	_, err = pool.Exec(ctx, `INSERT INTO local_sign_in(user_id,email,salt,password_hash) VALUES($1,'test@example.invalid',$2,$2)`, u.ID, bytes.Repeat([]byte{1}, 32))
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `INSERT INTO review_reminder_preferences(user_id,enabled,reminder_time,timezone,verified_email) VALUES($1,true,'00:00','UTC','test@example.invalid')`, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	cipher, err := secure.NewCipher(bytes.Repeat([]byte{42}, 32))
	if err != nil {
		t.Fatal(err)
	}
	s := New(config.Config{Environment: "local", DevAccessToken: testToken}, db, cipher, slog.New(slog.NewTextHandler(io.Discard, nil)), u.ID)
	t.Setenv("APP_PUBLIC_URL", "https://example.invalid")
	delay, err := s.nextReminderDelay(ctx)
	if err != nil || delay != time.Second {
		t.Fatalf("due reminder delay = %v, error = %v", delay, err)
	}
	calls := 0
	old := sendReminderEmail
	sendReminderEmail = func(_ context.Context, recipient, subject, text, html, key string) error {
		calls++
		if recipient != "test@example.invalid" || !strings.Contains(text, "Coffee") || !strings.HasPrefix(key, "review/") {
			t.Errorf("incorrect reminder payload")
		}
		return nil
	}
	defer func() { sendReminderEmail = old }()
	// An empty inbox is skipped.
	if err = s.runReviewReminders(ctx); err != nil {
		t.Fatal(err)
	}
	if calls != 0 {
		t.Fatal("empty inbox sent email")
	}
	// A pending delivery must wake the scheduler for its retry, even when the
	// next daily reminder is several hours away.
	_, err = pool.Exec(ctx, `UPDATE review_reminder_deliveries SET status='pending',next_attempt_at=now()+interval '2 minutes' WHERE user_id=$1`, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	delay, err = s.nextReminderDelay(ctx)
	if err != nil || delay < time.Minute || delay > 2*time.Minute {
		t.Fatalf("retry delay = %v, error = %v", delay, err)
	}
	_, err = pool.Exec(ctx, `DELETE FROM review_reminder_deliveries WHERE user_id=$1`, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `INSERT INTO transactions(id,user_id,amount_minor,currency,kind,transaction_date,merchant,review_status) VALUES($1,$2,2500,'INR','expense',current_date,'Coffee','needs_review')`, domain.NewID(), u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err = s.runReviewReminders(ctx); err != nil {
		t.Fatal(err)
	}
	if err = s.runReviewReminders(ctx); err != nil {
		t.Fatal(err)
	}
	if calls != 1 {
		t.Fatalf("sent %d emails, want 1", calls)
	}
}

func TestReminderVerificationAndPreferences(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" || !strings.Contains(dsn, "_test") {
		t.Fatal("isolated database required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, dsn, "local")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err = database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	server, user := testServer(t, pool)
	_, err = pool.Exec(ctx, `INSERT INTO local_sign_in(user_id,email,salt,password_hash) VALUES($1,'verify@example.invalid',$2,$2)`, user.ID, bytes.Repeat([]byte{1}, 32))
	if err != nil {
		t.Fatal(err)
	}
	old := sendReminderEmail
	defer func() { sendReminderEmail = old }()
	var code string
	sendReminderEmail = func(_ context.Context, recipient, subject, text, html, key string) error {
		parts := strings.Fields(text)
		for i, v := range parts {
			if v == "is" && i+1 < len(parts) {
				code = strings.TrimSuffix(parts[i+1], ".")
				break
			}
		}
		return nil
	}
	input := map[string]any{"enabled": true, "time": "20:45", "timezone": "Asia/Kolkata"}
	mustCall(t, server.URL, testToken, "POST", "/v1/reminders/test", nil, nil, 403)
	mustCall(t, server.URL, testToken, "PUT", "/v1/reminders", input, nil, 403)
	mustCall(t, server.URL, testToken, "POST", "/v1/reminders/verification", nil, nil, 200)
	mustCall(t, server.URL, testToken, "POST", "/v1/reminders/verification/confirm", map[string]string{"code": "00000000"}, nil, 422)
	if len(code) != 8 {
		t.Fatal("verification code missing")
	}
	mustCall(t, server.URL, testToken, "POST", "/v1/reminders/verification/confirm", map[string]string{"code": code}, nil, 200)
	pref := decodeResponse[reminderPreference](t, mustCall(t, server.URL, testToken, "PUT", "/v1/reminders", input, nil, 200))
	if !pref.EmailVerified || !pref.Enabled || pref.Time != "20:45" {
		t.Fatal("preference was not saved")
	}
	t.Setenv("APP_PUBLIC_URL", "https://example.invalid")
	_, err = pool.Exec(ctx, `INSERT INTO transactions(id,user_id,amount_minor,currency,kind,transaction_date,merchant,review_status) VALUES($1,$2,2500,'INR','expense',current_date,'Coffee','needs_review'),($3,$2,1000,'INR','expense',current_date,'Reviewed item','confirmed')`, domain.NewID(), user.ID, domain.NewID())
	if err != nil {
		t.Fatal(err)
	}
	var recipients []string
	sendReminderEmail = func(_ context.Context, recipient, subject, text, html, key string) error {
		recipients = append(recipients, recipient)
		if recipient != "verify@example.invalid" || !strings.HasPrefix(subject, "Test:") || !strings.Contains(text, "Coffee") || !strings.Contains(html, "Coffee") || strings.Contains(text, "Reviewed item") || !strings.HasPrefix(key, "test/") {
			t.Errorf("unexpected test email")
		}
		return nil
	}
	// The first unverified request also consumed a slot in this minute.
	mustCall(t, server.URL, testToken, "POST", "/v1/reminders/test", nil, nil, 200)
	mustCall(t, server.URL, testToken, "POST", "/v1/reminders/test", nil, nil, 429)
	if len(recipients) != 1 {
		t.Fatalf("sent %d test emails, want 1", len(recipients))
	}
	var deliveries int
	if err = pool.QueryRow(ctx, `SELECT count(*) FROM review_reminder_deliveries WHERE user_id=$1`, user.ID).Scan(&deliveries); err != nil || deliveries != 0 {
		t.Fatalf("test changed scheduled deliveries: %d, %v", deliveries, err)
	}
}
