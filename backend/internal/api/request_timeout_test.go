package api

import (
	"net/http"
	"testing"
	"time"
)

func TestPhotoRequestTimeout(t *testing.T) {
	if got := requestTimeout(http.MethodPut, "/v1/me/photo"); got != 25*time.Second {
		t.Fatalf("photo upload timeout = %v", got)
	}
	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/v1/me/photo"},
		{http.MethodPut, "/v1/me/display-name"},
	} {
		if got := requestTimeout(tc.method, tc.path); got != 10*time.Second {
			t.Fatalf("%s %s timeout = %v", tc.method, tc.path, got)
		}
	}
}
