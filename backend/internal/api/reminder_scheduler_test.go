package api

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestReminderSchedulerHealth(t *testing.T) {
	tests := []struct {
		name string
		env  string
		run  reminderSchedulerRun
		want int
	}{
		{name: "disabled", env: "false", want: http.StatusServiceUnavailable},
		{name: "not run", env: "true", want: http.StatusServiceUnavailable},
		{name: "failed", env: "true", run: reminderSchedulerRun{at: time.Now(), succeed: false}, want: http.StatusServiceUnavailable},
		{name: "stale", env: "true", run: reminderSchedulerRun{at: time.Now().Add(-3 * reminderSchedulerInterval), succeed: true}, want: http.StatusServiceUnavailable},
		{name: "healthy", env: "true", run: reminderSchedulerRun{at: time.Now(), succeed: true}, want: http.StatusOK},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("IS_RENDER", tt.env)
			s := &Server{schedulerRun: tt.run}
			response := httptest.NewRecorder()
			s.reminderSchedulerHealth(response, httptest.NewRequest(http.MethodGet, "/health/cron", nil))
			if response.Code != tt.want {
				t.Fatalf("got status %d; want %d", response.Code, tt.want)
			}
		})
	}
}

func TestReminderSchedulerRequiresRenderFlag(t *testing.T) {
	t.Setenv("IS_RENDER", "false")
	t.Setenv("RESEND_API_KEY", "configured")
	t.Setenv("REMINDER_FROM_EMAIL", "reminders@example.com")
	t.Setenv("APP_PUBLIC_URL", "https://example.com")

	s := &Server{}
	s.RunReminderScheduler(context.Background(), slog.New(slog.NewTextHandler(io.Discard, nil)))
	if !s.schedulerRun.at.IsZero() {
		t.Fatal("scheduler ran when IS_RENDER was not true")
	}
}
