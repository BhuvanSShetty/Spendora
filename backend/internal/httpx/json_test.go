package httpx

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestJSONBoundary(t *testing.T) {
	for _, body := range []string{`{"x":1}{"x":2}`, `{"secret":"value"}`, strings.Repeat(" ", 17000) + `{"x":1}`} {
		r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		var input struct {
			X int `json:"x"`
		}
		if Decode(w, r, &input) {
			t.Fatal("invalid/oversized request accepted")
		}
	}
}
