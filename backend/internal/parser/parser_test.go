package parser

import (
	"testing"
	"expensetracker/internal/domain"
)

func TestTransactionMessages(t *testing.T) {
	for _,tc:=range []struct{message,status,kind string;amount int64}{
		{"Your account XX1234 debited INR 450 at ABC CAFE","linked","expense",45000},
		{"Rs. 1,249.70 spent at GROCERY","linked","expense",124970},
		{"Account credited INR 5000 salary","linked","income",500000},
		{"Refund of INR 99.99 credited to your account","linked","refund",9999},
		{"OTP 123456 for purchase INR 450","ignored","",0},
		{"Payment INR 450 failed","ignored","",0},
		{"INR 450 will be debited tomorrow","needs_input","",0},
		{"Credit card payment INR 450 received","needs_input","",0},
		{"Account debited INR 450.123","needs_input","",0},
		{"Account debited INR 12,34","needs_input","",0},
		{"Your balance is INR 450","needs_input","",0},
		{"Debited INR 450; beneficiary credited INR 450","needs_input","",0},
	} {
		t.Run(tc.message,func(t *testing.T){
			got:=Parse(domain.CaptureInput{Message:tc.message},"2026-12-05")
			if got.Status!=tc.status { t.Fatalf("got %s; want %s",got.Status,tc.status) }
			if tc.kind!="" && (got.Transaction==nil || got.Transaction.Kind!=tc.kind || got.Transaction.AmountMinor!=tc.amount) { t.Fatalf("wrong parsed transaction: %+v",got.Transaction) }
			if tc.kind=="" && got.Transaction!=nil { t.Fatal("unsafe message produced an expense") }
		})
	}
}
