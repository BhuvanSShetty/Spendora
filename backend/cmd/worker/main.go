package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata"

	"expensetracker/internal/config"
	"expensetracker/internal/database"
	"expensetracker/internal/jobs"
	capturejobs "expensetracker/internal/jobs/capture"
	store "expensetracker/internal/repositories"
	"expensetracker/internal/secure"
	service "expensetracker/internal/services/capture"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil {
		logger.Error("worker stopped", "reason", err.Error())
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	startup, cancel := context.WithTimeout(ctx, 15*time.Second)
	pool, err := database.Open(startup, cfg.DatabaseURL, cfg.Environment)
	cancel()
	if err != nil {
		return err
	}
	defer pool.Close()
	db := store.New(pool)
	cipher, err := secure.NewCipher(cfg.EncryptionKey)
	if err != nil {
		return err
	}
	captures := service.NewCapture(db, cipher)
	captureJobs := capturejobs.NewCaptureJobs(captures, db, cipher)
	worker := jobs.NewWorker(db, logger)
	if err = worker.Register(capturejobs.CaptureSubmit, captureJobs.Handle); err != nil {
		return err
	}
	logger.Info("background worker started")
	return worker.Run(ctx)
}
