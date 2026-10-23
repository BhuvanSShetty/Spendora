package parser

import (
	"regexp"
	"strings"

	"expensetracker/internal/domain"
)

const Version = "bank-sms-v1"

var (
	amountPattern = regexp.MustCompile(`(?i)(?:INR|RS\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)`)
	ignoredPattern = regexp.MustCompile(`(?i)\b(otp|verification code|one.time password|failed|declined|unsuccessful)\b`)
	futurePattern = regexp.MustCompile(`(?i)\b(will be|scheduled|due|mandate registration|request to pay)\b`)
	debitPattern = regexp.MustCompile(`(?i)\b(debited|spent|paid|withdrawn|purchase)\b`)
	creditPattern = regexp.MustCompile(`(?i)\b(credited|received)\b`)
	refundPattern = regexp.MustCompile(`(?i)\b(refund|refunded|reversal|reversed)\b`)
	cardPaymentPattern = regexp.MustCompile(`(?i)(credit card.*(?:payment|repayment)|(?:payment|repayment).*credit card)`)
	merchantPattern = regexp.MustCompile(`(?i)\b(?:at|to)\s+([\p{L}\p{N}][\p{L}\p{N} .&@_/-]{0,79})`)
)

type Result struct {
	Status string
	Reason string
	Transaction *domain.TransactionInput
}

func Parse(input domain.CaptureInput, date string) Result {
	message := input.Message
	if ignoredPattern.MatchString(message) { return Result{Status: "ignored", Reason: "non_transaction_or_unsuccessful"} }
	if futurePattern.MatchString(message) { return Result{Status: "needs_input", Reason: "scheduled_or_ambiguous_payment"} }
	if cardPaymentPattern.MatchString(message) { return Result{Status: "needs_input", Reason: "possible_card_repayment"} }
	debit, credit := debitPattern.MatchString(message), creditPattern.MatchString(message)
	kind := ""
	switch {
	case refundPattern.MatchString(message) && !debit:
		kind = "refund"
	case debit && !credit:
		kind = "expense"
	case credit && !debit:
		kind = "income"
	default:
		return Result{Status: "needs_input", Reason: "unknown_transaction_direction"}
	}
	match := amountPattern.FindStringSubmatchIndex(message)
	if match == nil { return Result{Status: "needs_input", Reason: "amount_not_found"} }
	if match[1] < len(message) {
		next := message[match[1]]
		if (next >= '0' && next <= '9') || next == '.' || next == ',' { return Result{Status: "needs_input", Reason: "invalid_amount"} }
	}
	amount, err := domain.DecimalToMinor(message[match[2]:match[3]])
	if err != nil { return Result{Status: "needs_input", Reason: "invalid_amount"} }
	merchant := ""
	if m := merchantPattern.FindStringSubmatch(message); len(m) == 2 { merchant = strings.TrimSpace(m[1]) }
	return Result{Status: "linked", Transaction: &domain.TransactionInput{
		AmountMinor: amount, Currency: "INR", Kind: kind, TransactionDate: date,
		Merchant: merchant, ReviewStatus: "needs_review",
	}}
}
