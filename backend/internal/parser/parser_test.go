package parser

import (
	"expensetracker/internal/domain"
	"testing"
)

func TestTransactionMessages(t *testing.T) {
	for _, tc := range []struct {
		message, status, kind string
		amount                int64
	}{
		{"Your account XX1234 debited INR 450 at ABC CAFE", "linked", "expense", 45000},
		{"Rs. 1,249.70 spent at GROCERY", "linked", "expense", 124970},
		{"Account credited INR 5000 salary", "linked", "income", 500000},
		{"Refund of INR 99.99 credited to your account", "linked", "refund", 9999},
		{"OTP 123456 for purchase INR 450", "ignored", "", 0},
		{"Payment INR 450 failed", "ignored", "", 0},
		{"INR 450 will be debited tomorrow", "needs_input", "", 0},
		{"Credit card payment INR 450 received", "needs_input", "", 0},
		{"Account debited INR 450.123", "needs_input", "", 0},
		{"Account debited INR 12,34", "needs_input", "", 0},
		{"Your balance is INR 450", "needs_input", "", 0},
		{"Debited INR 450; beneficiary credited INR 450", "needs_input", "", 0},
		{"Dr Smith sent a payment request for Rs100", "needs_input", "", 0},
		{"Account Cr Rs.500", "linked", "income", 50000},
		{"Account Dr Rs100 and Cr Rs100", "needs_input", "", 0},
	} {
		t.Run(tc.message, func(t *testing.T) {
			got := Parse(domain.CaptureInput{Message: tc.message}, "2026-12-05")
			if got.Status != tc.status {
				t.Fatalf("got %s; want %s", got.Status, tc.status)
			}
			if tc.kind != "" && (got.Transaction == nil || got.Transaction.Kind != tc.kind || got.Transaction.AmountMinor != tc.amount) {
				t.Fatalf("wrong parsed transaction: %+v", got.Transaction)
			}
			if tc.kind == "" && got.Transaction != nil {
				t.Fatal("unsafe message produced an expense")
			}
		})
	}
}

func TestBankAlertsWithDates(t *testing.T) {
	tests := []struct {
		name, message, status, merchant, date string
		amount                                int64
	}{
		{"upi", "Sent Rs.270.00 from Example Bank A/c X1234 to SAMPLE CAFE on 09-12-26. UPI Ref 123456789012. Not done by you? Tap https://example.org/fraud", "linked", "SAMPLE CAFE", "2026-12-09", 27000},
		{"card", "Rs.5000.00 spent via Example Debit Card XX1234 at SAMPLE STORE BENGALURU on 08/12/2026. Avl bal Rs.15735.98 Not you? Tap https://example.org/fraud", "linked", "SAMPLE STORE BENGALURU", "2026-12-08", 500000},
		{"karnataka upi", "Your a/c XX1234 debited for Rs.264.60 on 08-12-26 trf to A SAMPLE RECIPIENT. UPI:123456789012.For dispute SMS BLOCK 1234 to 9000000000-ExampleBank", "linked", "A SAMPLE RECIPIENT", "2026-12-08", 26460},
		{"recipient initials", "Your a/c XX1234 debited for Rs.100 on 08-12-26 trf to A. SAMPLE STORE. UPI:123456789012", "linked", "A. SAMPLE STORE", "2026-12-08", 10000},
		{"union abbreviated debit", "Union Bank of India A/c*1234 Dr Rs254.00 on 08-12-26 21:29 by MB 123456789 Fv.SAMPLE SHOP, Bal Rs228.05 Not U?Call 18002333/SMS BLOCK 1234 to 9000000000", "linked", "SAMPLE SHOP", "2026-12-08", 25400},
		{"invalid date", "Rs.100 spent at SHOP on 31/02/2026.", "needs_input", "", "", 0},
		{"future date", "Rs.100 spent at SHOP on 11/12/2026.", "needs_input", "", "", 0},
		{"non transaction sent", "We sent Rs.100 payment request to you", "needs_input", "", "", 0},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := Parse(domain.CaptureInput{Message: tc.message}, "2026-12-10")
			if got.Status != tc.status {
				t.Fatalf("status %s, want %s", got.Status, tc.status)
			}
			if tc.status == "linked" && (got.Transaction == nil || got.Transaction.Kind != "expense" || got.Transaction.AmountMinor != tc.amount || got.Transaction.Merchant != tc.merchant || got.Transaction.TransactionDate != tc.date) {
				t.Fatalf("incorrect transaction: %+v", got.Transaction)
			}
		})
	}
}
