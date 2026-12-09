package api

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"expensetracker/internal/config"
)

func TestPasswordAuthOriginRequired(t *testing.T) {
	s := &Server{config: config.Config{Environment: "production", AuthMode: "password", CORSOrigins: []string{"https://spendora.example"}}, logger: slog.New(slog.NewTextHandler(io.Discard, nil))}
	handler := s.middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	for _, tc := range []struct {
		origin string
		want   int
	}{{"", 403}, {"https://evil.example", 403}, {"https://spendora.example", 204}} {
		r := httptest.NewRequest(http.MethodPost, "/v1/auth/sign-in", nil)
		if tc.origin != "" {
			r.Header.Set("Origin", tc.origin)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != tc.want {
			t.Errorf("origin %q: got %d want %d", tc.origin, w.Code, tc.want)
		}
	}
}

func TestProductionPasswordTokensUseDedicatedKey(t *testing.T) {
	s := &Server{config: config.Config{Environment: "production", AuthMode: "password", SessionSigningKey: "a-secure-example-signing-key-with-enough-bytes"}}
	session := localSessionPrefix + "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
	token, err := s.signLocalAccess("user-id", session)
	if err != nil {
		t.Fatal(err)
	}
	claims, err := s.parseLocalJWT(token, "spendora-local-access")
	if err != nil || claims.Subject != "user-id" {
		t.Fatalf("invalid issued token: %v", err)
	}
	other := &Server{config: config.Config{Environment: "production", SessionSigningKey: "another-key"}}
	if _, err = other.parseLocalJWT(token, "spendora-local-access"); err == nil {
		t.Fatal("accepted token signed with different key")
	}
}
