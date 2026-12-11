// Package domain exposes shared errors and feature-model aliases.
package domain

import "expensetracker/internal/core"

var (
	ErrNotFound  = core.ErrNotFound
	ErrConflict  = core.ErrConflict
	ErrForbidden = core.ErrForbidden
	ErrInvalid   = core.ErrInvalid
)

func NewID() string                              { return core.NewID() }
func ValidID(value string) bool                  { return core.ValidID(value) }
func DecimalToMinor(value string) (int64, error) { return core.DecimalToMinor(value) }
func ValidMonth(value string) bool               { return core.ValidMonth(value) }
