package core

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"regexp"
	"strconv"
	"strings"
)

var (
	ErrNotFound  = errors.New("not found")
	ErrConflict  = errors.New("conflict")
	ErrForbidden = errors.New("forbidden")
	ErrInvalid   = errors.New("invalid input")
	uuidPattern  = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
)

func NewID() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic("secure randomness unavailable")
	}
	b[6], b[8] = (b[6]&0x0f)|0x40, (b[8]&0x3f)|0x80
	s := hex.EncodeToString(b[:])
	return s[:8] + "-" + s[8:12] + "-" + s[12:16] + "-" + s[16:20] + "-" + s[20:]
}

func ValidID(s string) bool { return uuidPattern.MatchString(s) }

// DecimalToMinor performs exact INR conversion without floating point.
func DecimalToMinor(s string) (int64, error) {
	if strings.Contains(s, ",") {
		// Accept international and Indian grouping, but never arbitrary commas.
		grouped := regexp.MustCompile(`^(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,2}(?:,[0-9]{2})*,[0-9]{3})(?:\.[0-9]{1,2})?$`)
		if !grouped.MatchString(s) {
			return 0, ErrInvalid
		}
	}
	s = strings.ReplaceAll(s, ",", "")
	if !regexp.MustCompile(`^[0-9]+(?:\.[0-9]{1,2})?$`).MatchString(s) {
		return 0, ErrInvalid
	}
	parts := strings.Split(s, ".")
	whole, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || whole > 10_000_000_000 {
		return 0, ErrInvalid
	}
	var fraction int64
	if len(parts) == 2 {
		f := parts[1]
		if len(f) == 1 {
			f += "0"
		}
		fraction, _ = strconv.ParseInt(f, 10, 64)
	}
	amount := whole*100 + fraction
	if amount <= 0 || amount > 1_000_000_000_000 {
		return 0, ErrInvalid
	}
	return amount, nil
}
