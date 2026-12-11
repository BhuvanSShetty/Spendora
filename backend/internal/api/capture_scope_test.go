package api

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCaptureCredentialCannotReadOrDismissMessages(t *testing.T) {
	id := "41a52618-d4bf-4049-87fd-a1267551b35e"
	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/v1/captures/" + id + "/message"},
		{http.MethodPost, "/v1/captures/" + id + "/dismiss"},
	} {
		if captureCredentialRoute(httptest.NewRequest(tc.method, tc.path, nil)) {
			t.Fatalf("capture credential unexpectedly allowed %s %s", tc.method, tc.path)
		}
	}
}
