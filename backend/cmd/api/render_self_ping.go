package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"
)

// runRenderSelfPing is best effort: it cannot wake an instance once it sleeps.
func runRenderSelfPing(ctx context.Context, logger *slog.Logger) {
	if os.Getenv("IS_RENDER") != "true" {
		return
	}
	baseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("RENDER_EXTERNAL_URL")), "/")
	if baseURL == "" {
		logger.Warn("Render self-ping disabled: RENDER_EXTERNAL_URL is missing")
		return
	}
	client := &http.Client{Timeout: 10 * time.Second}
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/health/live", nil)
			if err != nil {
				logger.Warn("Render self-ping failed", "reason", err.Error())
				continue
			}
			resp, err := client.Do(req)
			if err != nil {
				if ctx.Err() == nil {
					logger.Warn("Render self-ping failed", "reason", err.Error())
				}
				continue
			}
			resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				logger.Warn("Render self-ping returned non-success status", "status", resp.StatusCode)
			} else {
				logger.Info("Render self-ping succeeded")
			}
		}
	}
}
