package api

import (
	"encoding/base64"
	"strings"
	"testing"

	"expensetracker/internal/config"
)

func TestReminderTimeValidation(t *testing.T) {
	for _, tc := range []struct {
		value string
		valid bool
	}{{"00:00", true}, {"23:59", true}, {"24:00", false}, {"9:00", false}, {"12:60", false}} {
		if reminderClock.MatchString(tc.value) != tc.valid {
			t.Errorf("unexpected validation for %q", tc.value)
		}
	}
}
func TestVerificationHashIsAccountBound(t *testing.T) {
	s := &Server{config: config.Config{Environment: "production", SessionSigningKey: base64.StdEncoding.EncodeToString([]byte(strings.Repeat("a", 32)))}}
	a := s.verificationHash("one", "12345678")
	b := s.verificationHash("two", "12345678")
	if string(a) == string(b) {
		t.Fatal("verification code must be bound to the account")
	}
}
