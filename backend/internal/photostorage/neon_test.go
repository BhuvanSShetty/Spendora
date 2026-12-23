package photostorage

import (
	"context"
	"errors"
	"fmt"
	"net"
	"reflect"
	"testing"
)

type testStatusError int

func (e testStatusError) Error() string       { return "storage response" }
func (e testStatusError) HTTPStatusCode() int { return int(e) }

type testOperationError struct{ err error }

func (e testOperationError) Error() string     { return "operation failed" }
func (e testOperationError) Unwrap() error     { return e.err }
func (e testOperationError) Service() string   { return "Storage" }
func (e testOperationError) Operation() string { return "Put" }

func TestStorageOperations(t *testing.T) {
	err := fmt.Errorf("outer: %w", testOperationError{err: testOperationError{err: errors.New("failed")}})
	if got := storageOperations(err); !reflect.DeepEqual(got, []string{"Storage.Put", "Storage.Put"}) {
		t.Fatalf("got %v", got)
	}
}

func TestStorageHTTPStatus(t *testing.T) {
	wrapped := fmt.Errorf("operation failed: %w", testStatusError(503))
	if status, ok := storageHTTPStatus(wrapped); !ok || status != 503 {
		t.Fatalf("got status %d, found %v", status, ok)
	}
	if status, ok := storageHTTPStatus(errors.New("no response")); ok || status != 0 {
		t.Fatalf("got status %d, found %v", status, ok)
	}
}

func TestStorageFailureDetails(t *testing.T) {
	err := fmt.Errorf("operation: %w", &net.DNSError{Err: "lookup failed"})
	if kind := storageFailureKind(err, 0); kind != "dns" {
		t.Fatalf("got %q", kind)
	}
	if kind := storageFailureKind(fmt.Errorf("operation: %w", context.DeadlineExceeded), 0); kind != "timeout" {
		t.Fatalf("got %q", kind)
	}
	if types := storageErrorTypes(err); !reflect.DeepEqual(types, []string{"*fmt.wrapError", "*net.DNSError"}) {
		t.Fatalf("got %v", types)
	}
}
