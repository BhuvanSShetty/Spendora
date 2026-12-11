package api

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"expensetracker/internal/config"
)

func TestAuthenticationAndOriginFailClosed(t *testing.T) {
	t.Setenv("IS_RENDER", "false")
	s := New(config.Config{Environment: "local", DevAccessToken: "local-development-token-change-before-sharing", CORSOrigins: []string{"http://localhost:3000"}}, nil, nil, slog.New(slog.NewTextHandler(io.Discard, nil)), "")
	for _, tc := range []struct {
		path, origin, token string
		want                int
	}{
		{"/v1/me", "", "", http.StatusUnauthorized},
		{"/v1/me", "", "wrong-token", http.StatusUnauthorized},
		{"/v1/me", "http://attacker.example", "", http.StatusForbidden},
		{"/health/live", "", "", http.StatusOK},
		{"/health/cron", "", "", http.StatusServiceUnavailable},
	} {
		r := httptest.NewRequest(http.MethodGet, tc.path, nil)
		if tc.origin != "" {
			r.Header.Set("Origin", tc.origin)
		}
		if tc.token != "" {
			r.Header.Set("Authorization", "Bearer "+tc.token)
		}
		w := httptest.NewRecorder()
		s.Handler().ServeHTTP(w, r)
		if w.Code != tc.want {
			t.Fatalf("%s: got %d; want %d", tc.path, w.Code, tc.want)
		}
	}
}

func TestRateLimiter(t *testing.T) {
	l := &Limiter{entries: map[string]rateEntry{}}
	now := time.Unix(120, 0)
	for range 120 {
		if !l.Allow("user-a", now) {
			t.Fatal("request rejected too early")
		}
	}
	if l.Allow("user-a", now) {
		t.Fatal("limit not enforced")
	}
	if !l.Allow("user-b", now) || !l.Allow("user-a", now.Add(time.Minute)) {
		t.Fatal("separate user or next window blocked")
	}
}
