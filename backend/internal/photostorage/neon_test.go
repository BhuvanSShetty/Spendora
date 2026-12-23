package photostorage

import (
	"errors"
	"fmt"
	"testing"
)

type testStatusError int

func (e testStatusError) Error() string       { return "storage response" }
func (e testStatusError) HTTPStatusCode() int { return int(e) }

func TestStorageHTTPStatus(t *testing.T) {
	wrapped := fmt.Errorf("operation failed: %w", testStatusError(503))
	if status, ok := storageHTTPStatus(wrapped); !ok || status != 503 {
		t.Fatalf("got status %d, found %v", status, ok)
	}
	if status, ok := storageHTTPStatus(errors.New("no response")); ok || status != 0 {
		t.Fatalf("got status %d, found %v", status, ok)
	}
}
