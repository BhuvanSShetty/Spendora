package loan

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"
)

var (
	ErrExceedsBalance = errors.New("the repayment cannot exceed the outstanding balance")
	ErrBeforeLoan     = errors.New("the repayment date cannot be before the loan date")
)

type Input struct {
	Name        string `json:"name"`
	Direction   string `json:"direction"`
	AmountMinor int64  `json:"amount_minor,string"`
	Date        string `json:"loan_date"`
	Note        string `json:"note"`
}

type Loan struct {
	ID string `json:"id"`
	Input
	RepaidMinor int64 `json:"repaid_minor,string"`
}

type RepaymentInput struct {
	AmountMinor int64  `json:"amount_minor,string"`
	Date        string `json:"payment_date"`
	Note        string `json:"note"`
}

type Repayment struct {
	ID string `json:"id"`
	RepaymentInput
}

func (input *Input) Validate() error {
	input.Name = strings.TrimSpace(input.Name)
	input.Note = strings.TrimSpace(input.Note)
	if input.Name == "" || utf8.RuneCountInString(input.Name) > 100 {
		return errors.New("Enter a name between 1 and 100 characters.")
	}
	if input.Direction != "lent" && input.Direction != "borrowed" {
		return errors.New("Choose whether you lent or borrowed the money.")
	}
	return validateAmountDateNote(input.AmountMinor, input.Date, input.Note)
}

func (input *RepaymentInput) Validate() error {
	input.Note = strings.TrimSpace(input.Note)
	return validateAmountDateNote(input.AmountMinor, input.Date, input.Note)
}

func validateAmountDateNote(amount int64, date, note string) error {
	if amount < 1 || amount > 1_000_000_000_000 {
		return errors.New("Enter a positive amount within the supported range.")
	}
	if day, err := time.Parse(time.DateOnly, date); err != nil || day.Year() < 1 || len(date) != 10 {
		return errors.New("Choose a valid date.")
	}
	if utf8.RuneCountInString(note) > 200 {
		return errors.New("Keep the note to 200 characters or fewer.")
	}
	return nil
}
