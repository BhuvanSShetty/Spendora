package main

import (
	"context"
	"log/slog"
	"os"
	"time"

	"expensetracker/internal/config"
	"expensetracker/internal/database"
)

func main() {
	if err := run(); err != nil {
		slog.Error("migration failed", "reason", err.Error())
		os.Exit(1)
	}
	slog.Info("database migrations applied")
}

func run() error {
	env, dsn, err := config.LoadDatabase()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, dsn, env)
	if err != nil {
		return err
	}
	defer pool.Close()
	return database.Migrate(ctx, pool)
}
