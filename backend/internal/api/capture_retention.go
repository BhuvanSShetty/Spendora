package api

import (
	"context"
	"log/slog"
	"time"
)

// RunCapturePayloadCleanup removes successfully parsed message bodies from all sources.
// Unresolved messages remain available in the review inbox.
func (s *Server) RunCapturePayloadCleanup(ctx context.Context, logger *slog.Logger) {
	cleanup := func() {
		work, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		result, err := s.store.Pool.Exec(work, `UPDATE capture_events SET encrypted_payload=NULL
            WHERE status='linked' AND encrypted_payload IS NOT NULL
              AND received_at < now()-interval '10 days'`)
		if err != nil {
			logger.Warn("Capture message cleanup failed", "error_type", "database")
			return
		}
		if count := result.RowsAffected(); count > 0 {
			logger.Info("Capture message cleanup completed", "removed_bodies", count)
		}
	}
	cleanup()
	ticker := time.NewTicker(24 * time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			cleanup()
		}
	}
}
