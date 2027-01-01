package parser

import (
	"regexp"
	"strings"
	"time"

	"expensetracker/internal/domain"
)

const Version = "bank-sms-v4"

var (
	amountPattern            = regexp.MustCompile(`(?i)(?:INR|RS\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)`)
	ignoredPattern           = regexp.MustCompile(`(?i)\b(otp|verification code|one.time password|failed|declined|unsuccessful)\b`)
	futurePattern            = regexp.MustCompile(`(?i)\b(will be|scheduled|due|mandate registration|request to pay)\b`)
	debitPattern             = regexp.MustCompile(`(?i)\b(debited|spent|paid|withdrawn|purchase)\b`)
	shortDebitPattern        = regexp.MustCompile(`(?i)\bdr\.?\s*(?:inr|rs\.?|₹)\s*[0-9]`)
	shortCreditPattern       = regexp.MustCompile(`(?i)\bcr\.?\s*(?:inr|rs\.?|₹)\s*[0-9]`)
	sentFromPattern          = regexp.MustCompile(`(?i)\bsent\s+(?:inr|rs\.?|₹)\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?\s+from\b`)
	creditPattern            = regexp.MustCompile(`(?i)\b(credited|received)\b`)
	refundPattern            = regexp.MustCompile(`(?i)\b(refund|refunded|reversal|reversed)\b`)
	cardPaymentPattern       = regexp.MustCompile(`(?i)(credit card.*(?:payment|repayment)|(?:payment|repayment).*credit card)`)
	merchantPattern          = regexp.MustCompile(`(?i)\b(?:at|to)\s+([\p{L}\p{N}][\p{L}\p{N} .&@_/-]{0,79})`)
	creditSenderPattern      = regexp.MustCompile(`(?i)\bfrom\s+([\p{L}\p{N}][\p{L}\p{N} .&@_/-]{0,79}?)\s+(?:under\s+upi|on\s+\d|via\s+upi)\b`)
	bankReferencePattern     = regexp.MustCompile(`(?i)\bupi\s+(?:reference(?:\s+number)?|ref(?:no|\s+no\.?)?)(?:\s*\(rrn\))?\s*[:.#-]?\s*([0-9]{10,16})\b`)
	favourPattern            = regexp.MustCompile(`(?i)\bfv\.\s*([\p{L}\p{N}][\p{L}\p{N} &@_/-]{0,79})`)
	merchantReferencePattern = regexp.MustCompile(`(?i)\.\s*(?:upi|imps|neft|ref(?:erence)?)\b`)
	transactionDatePattern   = regexp.MustCompile(`(?i)\bon\s+(\d{1,2}[-/]\d{1,2}[-/](?:\d{4}|\d{2}))\b`)
)

type Result struct {
	Status      string
	Reason      string
	Transaction *domain.TransactionInput
}

// BankReference identifies a UPI reference only when its label is explicit.
func BankReference(message string) string {
	if match := bankReferencePattern.FindStringSubmatch(message); len(match) == 2 {
		return match[1]
	}
	return ""
}

func Ignored(message string) (Result, bool) {
	if !ignoredPattern.MatchString(message) {
		return Result{}, false
	}
	return Result{Status: "ignored", Reason: "non_transaction_or_unsuccessful"}, true
}

func Parse(input domain.CaptureInput, date string) Result {
	message := input.Message
	if result, ok := Ignored(message); ok {
		return result
	}
	if futurePattern.MatchString(message) {
		return Result{Status: "needs_input", Reason: "scheduled_or_ambiguous_payment"}
	}
	if cardPaymentPattern.MatchString(message) {
		return Result{Status: "needs_input", Reason: "possible_card_repayment"}
	}
	debit, credit := debitPattern.MatchString(message) || shortDebitPattern.MatchString(message) || sentFromPattern.MatchString(message), creditPattern.MatchString(message) || shortCreditPattern.MatchString(message)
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
	if match == nil {
		return Result{Status: "needs_input", Reason: "amount_not_found"}
	}
	if match[1] < len(message) {
		next := message[match[1]]
		if (next >= '0' && next <= '9') || next == '.' || next == ',' {
			return Result{Status: "needs_input", Reason: "invalid_amount"}
		}
	}
	amount, err := domain.DecimalToMinor(message[match[2]:match[3]])
	if err != nil {
		return Result{Status: "needs_input", Reason: "invalid_amount"}
	}
	merchant := ""
	if m := creditSenderPattern.FindStringSubmatch(message); credit && !debit && len(m) == 2 {
		merchant = strings.TrimSpace(m[1])
	} else if m := favourPattern.FindStringSubmatch(message); len(m) == 2 {
		merchant = strings.TrimSpace(m[1])
	} else if m := merchantPattern.FindStringSubmatch(message); len(m) == 2 {
		merchant = m[1]
		if dateIndex := transactionDatePattern.FindStringIndex(merchant); dateIndex != nil {
			merchant = merchant[:dateIndex[0]]
		}
		if referenceIndex := merchantReferencePattern.FindStringIndex(merchant); referenceIndex != nil {
			merchant = merchant[:referenceIndex[0]]
		}
		merchant = strings.Trim(strings.TrimSpace(merchant), ". ")
	}
	if match := transactionDatePattern.FindStringSubmatch(message); len(match) == 2 {
		var parsed time.Time
		var err error
		for _, layout := range []string{"2-1-2006", "2-1-06", "2/1/2006", "2/1/06"} {
			parsed, err = time.Parse(layout, match[1])
			if err == nil {
				break
			}
		}
		if err != nil {
			return Result{Status: "needs_input", Reason: "invalid_transaction_date"}
		}
		if parsed.Format(time.DateOnly) > date {
			return Result{Status: "needs_input", Reason: "future_transaction_date"}
		}
		date = parsed.Format(time.DateOnly)
	}
	return Result{Status: "linked", Transaction: &domain.TransactionInput{
		AmountMinor: amount, Currency: "INR", Kind: kind, TransactionDate: date,
		Merchant: merchant, ReviewStatus: "needs_review",
	}}
}
