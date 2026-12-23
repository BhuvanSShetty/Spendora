package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type reminderPayload struct {
	Email   string `json:"email"`
	Subject string `json:"subject"`
	Text    string `json:"text"`
	HTML    string `json:"html,omitempty"`
}

const (
	reminderSchedulerInterval = 5 * time.Minute // Retry after a processing failure.
	reminderMaxSleep          = 6 * time.Hour   // Reconcile changes from other instances.
)

type reminderSchedulerRun struct {
	at      time.Time
	next    time.Time
	succeed bool
}

// RunReminderScheduler stops with the server. A free Render instance can sleep,
// so scheduled reminders may be delayed until it wakes up again.
func (s *Server) RunReminderScheduler(ctx context.Context, logger *slog.Logger) {
	if os.Getenv("IS_RENDER") != "true" {
		logger.Info("review reminder scheduler disabled: IS_RENDER is not true")
		return
	}
	if os.Getenv("RESEND_API_KEY") == "" || os.Getenv("REMINDER_FROM_EMAIL") == "" || os.Getenv("APP_PUBLIC_URL") == "" {
		logger.Info("review reminders disabled: mail configuration missing")
		return
	}
	run := func() time.Duration {
		c, cancel := context.WithTimeout(ctx, 2*time.Minute)
		defer cancel()
		err := s.runReviewReminders(c)
		delay := reminderSchedulerInterval
		if err == nil {
			delay, err = s.nextReminderDelay(c)
		}
		now := time.Now()
		s.schedulerMu.Lock()
		s.schedulerRun = reminderSchedulerRun{at: now, next: now.Add(delay), succeed: err == nil}
		s.schedulerMu.Unlock()
		if err != nil {
			logger.Error("review reminder processing failed", "reason", err.Error())
		}
		return delay
	}
	for {
		timer := time.NewTimer(run())
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-s.reminderWake:
			timer.Stop()
		case <-timer.C:
		}
	}
}

// Wake the local scheduler after a preference change. A buffered signal also
// covers changes made while a scheduling pass is in progress.
func (s *Server) wakeReminderScheduler() {
	select {
	case s.reminderWake <- struct{}{}:
	default:
	}
}

// nextReminderDelay schedules the next local daily reminder or delivery retry.
// The upper bound lets a single instance reconcile changes made elsewhere.
func (s *Server) nextReminderDelay(ctx context.Context) (time.Duration, error) {
	var seconds float64
	err := s.store.Pool.QueryRow(ctx, `WITH prefs AS (
 SELECT p.user_id,p.reminder_time,p.timezone,now() AT TIME ZONE p.timezone AS local_now
 FROM review_reminder_preferences p JOIN local_sign_in l ON l.user_id=p.user_id
 WHERE p.enabled AND p.verified_email<>'' AND p.verified_email=l.email
), daily AS (
 SELECT CASE
   WHEN d.user_id IS NOT NULL THEN ((p.local_now::date+1)+p.reminder_time) AT TIME ZONE p.timezone
   WHEN p.local_now::time>=p.reminder_time THEN now()
   ELSE (p.local_now::date+p.reminder_time) AT TIME ZONE p.timezone END AS due_at
 FROM prefs p LEFT JOIN review_reminder_deliveries d
   ON d.user_id=p.user_id AND d.reminder_date=p.local_now::date
), retries AS (
 SELECT CASE WHEN d.status='pending' THEN d.next_attempt_at ELSE d.lease_until END AS due_at
 FROM review_reminder_deliveries d JOIN prefs p ON p.user_id=d.user_id
 WHERE d.created_at>now()-interval '23 hours' AND d.attempts<8
   AND (d.status='pending' OR (d.status='sending' AND d.lease_until IS NOT NULL))
)
SELECT COALESCE(EXTRACT(epoch FROM (min(due_at)-now())),21600)::float8
FROM (SELECT due_at FROM daily UNION ALL SELECT due_at FROM retries) candidates`).Scan(&seconds)
	if err != nil {
		return reminderSchedulerInterval, err
	}
	return boundedReminderDelay(seconds), nil
}

func boundedReminderDelay(seconds float64) time.Duration {
	if seconds <= 1 {
		return time.Second
	}
	if seconds >= reminderMaxSleep.Seconds() {
		return reminderMaxSleep
	}
	return time.Duration(seconds * float64(time.Second))
}

func (s *Server) reminderSchedulerHealth(w http.ResponseWriter, _ *http.Request) {
	if os.Getenv("IS_RENDER") != "true" {
		writeError(w, http.StatusServiceUnavailable, "scheduler_disabled", "Reminder scheduler is disabled.")
		return
	}
	s.schedulerMu.RLock()
	lastRun := s.schedulerRun
	s.schedulerMu.RUnlock()
	if lastRun.at.IsZero() || !lastRun.succeed || lastRun.next.IsZero() || time.Now().After(lastRun.next.Add(2*reminderSchedulerInterval)) {
		writeError(w, http.StatusServiceUnavailable, "scheduler_unhealthy", "Reminder scheduler has not completed successfully recently.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{
		"status":   "healthy",
		"last_run": lastRun.at.UTC().Format(time.RFC3339),
	})
}

func (s *Server) runReviewReminders(ctx context.Context) error {
	// A unique local calendar date per user makes repeated scheduler ticks safe.
	_, err := s.store.Pool.Exec(ctx, `INSERT INTO review_reminder_deliveries(user_id,reminder_date,status)
 SELECT p.user_id,(now() AT TIME ZONE p.timezone)::date,'pending' FROM review_reminder_preferences p JOIN local_sign_in l ON l.user_id=p.user_id
 WHERE p.enabled AND p.verified_email<>'' AND p.verified_email=l.email AND (now() AT TIME ZONE p.timezone)::time >= p.reminder_time
 ON CONFLICT(user_id,reminder_date) DO NOTHING`)
	if err != nil {
		return err
	}
	for i := 0; i < 100; i++ {
		var userID, date string
		var raw []byte
		err = s.store.Pool.QueryRow(ctx, `WITH candidate AS (SELECT d.user_id,d.reminder_date FROM review_reminder_deliveries d JOIN review_reminder_preferences p ON p.user_id=d.user_id JOIN local_sign_in l ON l.user_id=d.user_id WHERE p.enabled AND p.verified_email=l.email AND p.verified_email<>'' AND d.created_at>now()-interval '23 hours' AND d.attempts<8 AND ((d.status='pending' AND d.next_attempt_at<=now()) OR (d.status='sending' AND d.lease_until<now())) ORDER BY d.created_at FOR UPDATE OF d SKIP LOCKED LIMIT 1) UPDATE review_reminder_deliveries d SET status='sending',attempts=d.attempts+1,lease_until=now()+interval '3 minutes',updated_at=now() FROM candidate c WHERE d.user_id=c.user_id AND d.reminder_date=c.reminder_date RETURNING d.user_id::text,d.reminder_date::text,d.payload`).Scan(&userID, &date, &raw)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return err
		}
		payload := reminderPayload{}
		if len(raw) > 0 {
			if err = json.Unmarshal(raw, &payload); err != nil {
				return err
			}
		} else {
			items, unresolved, e := s.reminderReviewItems(ctx, userID)
			if e != nil {
				return e
			}
			if len(items) == 0 && unresolved == 0 {
				_, e = s.store.Pool.Exec(ctx, `UPDATE review_reminder_deliveries SET status='skipped',lease_until=NULL,updated_at=now() WHERE user_id=$1 AND reminder_date=$2`, userID, date)
				if e != nil {
					return e
				}
				continue
			}
			var displayName string
			e = s.store.Pool.QueryRow(ctx, `SELECT p.verified_email, u.display_name FROM review_reminder_preferences p JOIN local_sign_in l ON l.user_id=p.user_id JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND p.enabled AND p.verified_email=l.email`, userID).Scan(&payload.Email, &displayName)
			if e != nil {
				return e
			}
			payload.Subject = "Your Spendora review reminder"
			reviewURL := strings.TrimRight(os.Getenv("APP_PUBLIC_URL"), "/") + "/review"
			payload.Text, payload.HTML, e = renderReviewEmail(displayName, items, unresolved, reviewURL)
			if e != nil {
				return e
			}
			raw, e = json.Marshal(payload)
			if e != nil {
				return e
			}
			_, e = s.store.Pool.Exec(ctx, `UPDATE review_reminder_deliveries SET payload=$3::jsonb WHERE user_id=$1 AND reminder_date=$2 AND status='sending'`, userID, date, raw)
			if e != nil {
				return e
			}
		}
		err = sendReminderEmail(ctx, payload.Email, payload.Subject, payload.Text, payload.HTML, "review/"+userID+"/"+date)
		if err != nil {
			_, e := s.store.Pool.Exec(ctx, `UPDATE review_reminder_deliveries SET status=CASE WHEN attempts>=8 THEN 'failed' ELSE 'pending' END,next_attempt_at=now()+interval '5 minutes',lease_until=NULL,updated_at=now() WHERE user_id=$1 AND reminder_date=$2`, userID, date)
			if e != nil {
				return e
			}
			continue
		}
		_, err = s.store.Pool.Exec(ctx, `UPDATE review_reminder_deliveries SET status='sent',lease_until=NULL,updated_at=now() WHERE user_id=$1 AND reminder_date=$2`, userID, date)
		if err != nil {
			return err
		}
	}
	return nil
}

// reminderReviewItems is shared by scheduled and test emails so both use the
// same current inbox data and filtering rules.
func (s *Server) reminderReviewItems(ctx context.Context, userID string) ([]string, int, error) {
	rows, err := s.store.Pool.Query(ctx, `SELECT COALESCE(NULLIF(merchant,''),'Transaction'),amount_minor,transaction_date::text FROM transactions WHERE user_id=$1 AND deleted_at IS NULL AND review_status='needs_review' AND posting_status='posted' ORDER BY transaction_date,id`, userID)
	if err != nil {
		return nil, 0, err
	}
	var items []string
	for rows.Next() {
		var merchant, date string
		var amount int64
		if err = rows.Scan(&merchant, &amount, &date); err != nil {
			rows.Close()
			return nil, 0, err
		}
		merchant = strings.ReplaceAll(strings.ReplaceAll(merchant, "\n", " "), "\r", " ")
		items = append(items, fmt.Sprintf("%s — Rs.%d.%02d — %s", merchant, amount/100, amount%100, date))
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, 0, err
	}
	var unresolved int
	err = s.store.Pool.QueryRow(ctx, `SELECT count(*) FROM capture_events WHERE user_id=$1 AND status='needs_input'`, userID).Scan(&unresolved)
	return items, unresolved, err
}
