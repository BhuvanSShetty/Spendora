// admin is an operator-only command for closed-beta access. It requires direct
// database credentials. No HTTP route can grant an entitlement or impersonate users.
package main

import (
	"context"
	"errors"
	"flag"
	"log/slog"
	"os"
	"time"

	"expensetracker/internal/config"
	"expensetracker/internal/database"
	"expensetracker/internal/domain"
	store "expensetracker/internal/repositories"
)

func main() {
	userID := flag.String("user", "", "Existing user UUID")
	days := flag.Int("days", 30, "Days of manual capture access (1-366)")
	revoke := flag.Bool("revoke", false, "Revoke all local/manual capture grants for this user")
	flag.Parse()
	if err := run(*userID, *days, *revoke); err != nil {
		slog.Error("admin operation failed", "reason", err.Error())
		os.Exit(1)
	}
	slog.Info("capture entitlement updated")
}

func run(userID string, days int, revoke bool) error {
	if !domain.ValidID(userID) || days < 1 || days > 366 {
		return errors.New("valid -user UUID and -days 1-366 are required")
	}
	env, dsn, err := config.LoadDatabase()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	pool, err := database.Open(ctx, dsn, env)
	if err != nil {
		return err
	}
	defer pool.Close()
	db := store.New(pool)
	if _, err = db.User(ctx, userID); err != nil {
		return err
	}
	if revoke {
		_, err = pool.Exec(ctx, `UPDATE subscriptions SET status='revoked' WHERE user_id=$1`, userID)
		return err
	}
	return db.GrantCapture(ctx, userID, "manual", days)
}
