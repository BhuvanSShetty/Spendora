package parser

import "testing"

func TestAccountLastFour(t *testing.T) {
	tests := []struct{ message, want string }{
		{"Your a/c XX1234 debited Rs.264", "1234"},
		{"Union Bank A/c*1234 Dr Rs254", "1234"},
		{"Card ending in 4821 spent Rs.20", "4821"},
		{"A/c XX1234 to a/c XX5678", ""},
		{"A/c XX1234 and account XX1234", "1234"},
		{"Reference 1234 debited Rs.20", ""},
		{"Account 12345678 debited Rs.20", ""},
		{"OTP 1234", ""},
		{"Debited Rs.20 to account XX1234", ""},
	}
	for _, tt := range tests {
		if got := AccountLastFour(tt.message); got != tt.want {
			t.Errorf("AccountLastFour(%q) = %q, want %q", tt.message, got, tt.want)
		}
	}
}
