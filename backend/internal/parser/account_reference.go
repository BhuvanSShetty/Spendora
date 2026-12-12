package parser

import (
	"regexp"
	"strings"
)

// AccountLastFour extracts an account or card reference only when the message
// identifies one unambiguous four-digit suffix.
var accountReferencePattern = regexp.MustCompile(`(?i)\b(?:a/c|acct|account|card)(?:\s+(?:no\.?|number))?\s*(?:(?:ending|ends)(?:\s+in)?\s*)?[:.#-]?\s*[*xX•-]*\s*([0-9]{4})\b`)

var destinationAccountPattern = regexp.MustCompile(`(?i)\b(?:to|beneficiary)\s+(?:a/c|acct|account|card)\b`)

func AccountLastFour(message string) string {
	if destinationAccountPattern.MatchString(message) {
		return ""
	}
	matches := accountReferencePattern.FindAllStringSubmatch(message, -1)
	result := ""
	for _, match := range matches {
		if result != "" && result != match[1] {
			return ""
		}
		result = match[1]
	}
	return strings.TrimSpace(result)
}
