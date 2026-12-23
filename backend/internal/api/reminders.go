package api

import (
	"errors"
	"net/http"
	"regexp"
	"time"

	"expensetracker/internal/httpx"
	"github.com/jackc/pgx/v5"
)

var reminderClock = regexp.MustCompile(`^(?:[01][0-9]|2[0-3]):[0-5][0-9]$`)

type reminderPreference struct {
	Enabled       bool   `json:"enabled"`
	Time          string `json:"time"`
	Timezone      string `json:"timezone"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
}

func (s *Server) getReminderPreference(w http.ResponseWriter, r *http.Request) {
	actor := httpx.Actor(r)
	var pref reminderPreference
	var verified string
	err := s.store.Pool.QueryRow(r.Context(), `SELECT COALESCE(p.enabled,false), COALESCE(to_char(p.reminder_time,'HH24:MI'),'21:00'), COALESCE(p.timezone,u.timezone), COALESCE(l.email,''), COALESCE(p.verified_email,'') FROM users u LEFT JOIN local_sign_in l ON l.user_id=u.id LEFT JOIN review_reminder_preferences p ON p.user_id=u.id WHERE u.id=$1`, actor.UserID).Scan(&pref.Enabled, &pref.Time, &pref.Timezone, &pref.Email, &verified)
	if err != nil {
		writeError(w, 503, "reminder_unavailable", "Could not load reminder settings.")
		return
	}
	pref.EmailVerified = pref.Email != "" && pref.Email == verified
	writeJSON(w, 200, pref)
}

func (s *Server) putReminderPreference(w http.ResponseWriter, r *http.Request) {
	actor := httpx.Actor(r)
	var input struct {
		Enabled  bool   `json:"enabled"`
		Time     string `json:"time"`
		Timezone string `json:"timezone"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	if !reminderClock.MatchString(input.Time) {
		writeError(w, 422, "invalid_time", "Choose a valid reminder time.")
		return
	}
	if _, err := time.LoadLocation(input.Timezone); err != nil {
		writeError(w, 422, "invalid_timezone", "Choose a valid timezone.")
		return
	}
	var knownTimezone bool
	if len(input.Timezone) > 100 {
		writeError(w, 422, "invalid_timezone", "Choose a valid timezone.")
		return
	}
	if err := s.store.Pool.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=$1)`, input.Timezone).Scan(&knownTimezone); err != nil {
		writeError(w, 503, "reminder_unavailable", "Could not check the timezone.")
		return
	}
	if !knownTimezone {
		writeError(w, 422, "invalid_timezone", "Choose a valid timezone.")
		return
	}
	if input.Enabled {
		var verified bool
		err := s.store.Pool.QueryRow(r.Context(), `SELECT EXISTS (SELECT 1 FROM review_reminder_preferences p JOIN local_sign_in l ON l.user_id=p.user_id WHERE p.user_id=$1 AND p.verified_email<>'' AND p.verified_email=l.email)`, actor.UserID).Scan(&verified)
		if err != nil {
			writeError(w, 503, "reminder_unavailable", "Could not save reminder settings.")
			return
		}
		if !verified {
			writeError(w, 403, "email_unverified", "Verify your email before turning on reminders.")
			return
		}
	}
	_, err := s.store.Pool.Exec(r.Context(), `INSERT INTO review_reminder_preferences(user_id,enabled,reminder_time,timezone) VALUES($1,$2,$3::time,$4) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,reminder_time=excluded.reminder_time,timezone=excluded.timezone,updated_at=now()`, actor.UserID, input.Enabled, input.Time, input.Timezone)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		writeError(w, 503, "reminder_unavailable", "Could not save reminder settings.")
		return
	}
	s.wakeReminderScheduler()
	s.getReminderPreference(w, r)
}
