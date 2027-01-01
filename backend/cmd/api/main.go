package main

import (
	"context"
	"expensetracker/internal/api"
	"expensetracker/internal/config"
	"expensetracker/internal/database"
	"expensetracker/internal/photostorage"
	store "expensetracker/internal/repositories"
	"expensetracker/internal/secure"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata"
)

func main() {
	if len(os.Args) == 2 && os.Args[1] == "healthcheck" {
		healthcheck()
		return
	}
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil {
		logger.Error("server stopped", "reason", err.Error())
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
	localID := ""
	if cfg.Environment == "local" {
		seedCtx, seedCancel := context.WithTimeout(ctx, 10*time.Second)
		u, seedErr := db.EnsureLocalUser(seedCtx)
		seedCancel()
		if seedErr != nil {
			return seedErr
		}
		localID = u.ID
	}
	cipher, err := secure.NewCipher(cfg.EncryptionKey)
	if err != nil {
		return err
	}
	photos, err := photostorage.FromEnvironment(ctx, logger)
	if err != nil {
		return err
	}
	if photos == nil {
		logger.Info("profile photo storage is disabled")
	} else {
		logger.Info("profile photo storage initialized")
	}
	application := api.New(cfg, db, cipher, logger, localID, photos)
	go application.RunReminderScheduler(ctx, logger)
	go application.RunGmailScheduler(ctx)
	go application.RunCapturePayloadCleanup(ctx, logger)
	go runRenderSelfPing(ctx, logger)
	handler := application.Handler()
	server := &http.Server{
		Addr:              cfg.ListenAddr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	errors := make(chan error, 1)
	go func() {
		logger.Info("API listening", "address", cfg.ListenAddr, "environment", cfg.Environment)
		errors <- server.ListenAndServe()
	}()
	select {
	case <-ctx.Done():
		shutdown, done := context.WithTimeout(context.Background(), 10*time.Second)
		defer done()
		return server.Shutdown(shutdown)
	case err := <-errors:
		if err == http.ErrServerClosed {
			return nil
		}
		return err
	}
}

func healthcheck() {
	address := os.Getenv("LISTEN_ADDR")
	if address == "" {
		address = ":8080"
	}
	_, port, err := net.SplitHostPort(address)
	if err != nil {
		os.Exit(1)
	}
	client := http.Client{Timeout: 3 * time.Second}
	response, err := client.Get("http://127.0.0.1:" + port + "/health/live")
	if err != nil {
		os.Exit(1)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		os.Exit(1)
	}
}
