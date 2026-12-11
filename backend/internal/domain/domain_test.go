package domain

import "testing"

func TestDecimalToMinor(t *testing.T) {
	for _, tc := range []struct {
		input string
		want  int64
	}{
		{"0.01", 1}, {"450", 45000}, {"1249.70", 124970}, {"1,234.56", 123456}, {"1,23,456.78", 12345678}, {"12,345,678.90", 1234567890},
	} {
		t.Run(tc.input, func(t *testing.T) {
			got, err := DecimalToMinor(tc.input)
			if err != nil || got != tc.want {
				t.Fatalf("got %d, %v; want %d", got, err, tc.want)
			}
		})
	}
	for _, input := range []string{"0", "-10", "1.001", "1e3", "NaN", "12,34", "1,,000", "10000000000.01", "999999999999999999999", ""} {
		t.Run("invalid_"+input, func(t *testing.T) {
			if _, err := DecimalToMinor(input); err == nil {
				t.Fatal("accepted invalid amount")
			}
		})
	}
}

func TestTransactionValidation(t *testing.T) {
	valid := TransactionInput{AmountMinor: 1, Currency: "INR", Kind: "expense", TransactionDate: "2026-12-05", ReviewStatus: "needs_review"}
	if err := valid.Validate(); err != nil {
		t.Fatal(err)
	}
	for _, change := range []func(*TransactionInput){
		func(v *TransactionInput) { v.AmountMinor = -1 },
		func(v *TransactionInput) { v.Currency = "USD" },
		func(v *TransactionInput) { v.TransactionDate = "2026-02-30" },
		func(v *TransactionInput) { v.ReviewStatus = "whatever" },
		func(v *TransactionInput) { id := "foreign SQL"; v.AccountID = &id },
	} {
		input := valid
		change(&input)
		if err := input.Validate(); err == nil {
			t.Fatal("invalid financial input accepted")
		}
	}
}

func TestNewID(t *testing.T) {
	a, b := NewID(), NewID()
	if !ValidID(a) || !ValidID(b) || a == b || a[14] != '4' {
		t.Fatal("invalid UUID generation")
	}
}
