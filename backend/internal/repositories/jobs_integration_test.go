//go:build integration

package repositories

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"expensetracker/internal/database"
	"expensetracker/internal/domain"
	"expensetracker/internal/secure"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestJobLeasesAndDedupe(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	cfg, err := pgxpool.ParseConfig(dsn)
	if dsn == "" || err != nil || !strings.HasSuffix(cfg.ConnConfig.Database, "_test") {
		t.Fatal("a dedicated TEST_DATABASE_URL ending in _test is required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, dsn, "local")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err = database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	s := New(pool)
	u, err := s.Identity(ctx, "job-test", domain.NewID())
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(context.Background(), `DELETE FROM users WHERE id=$1`, u.ID)
	job := domain.Job{UserID: u.ID, Kind: "test.task", DedupeKey: domain.NewID(), RequestHash: secure.Hash("payload"), Payload: []byte("encrypted"), MaxAttempts: 2}
	id, err := s.EnqueueJob(ctx, job)
	if err != nil {
		t.Fatal(err)
	}
	repeated, err := s.EnqueueJob(ctx, job)
	if err != nil || repeated != id {
		t.Fatal("retry enqueued a second job")
	}
	changed := job
	changed.RequestHash = secure.Hash("different")
	if _, err = s.EnqueueJob(ctx, changed); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("conflicting payload accepted")
	}
	claimed, err := s.ClaimJob(ctx, []string{"test.task"}, time.Minute)
	if err != nil || claimed.ID != id {
		t.Fatal("job not claimed")
	}
	if _, err = s.ClaimJob(ctx, []string{"test.task"}, time.Minute); !errors.Is(err, domain.ErrNotFound) {
		t.Fatal("active lease claimed twice")
	}
	if _, err = pool.Exec(ctx, `UPDATE background_jobs SET lease_expires_at=now()-interval '1 second' WHERE id=$1`, id); err != nil {
		t.Fatal(err)
	}
	if err = s.CompleteJob(ctx, claimed); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("expired worker acknowledged job")
	}
	second, err := s.ClaimJob(ctx, []string{"test.task"}, time.Minute)
	if err != nil || second.Attempts != 2 || second.LeaseToken == claimed.LeaseToken {
		t.Fatal("expired lease not recovered safely")
	}
	if err = s.CompleteJob(ctx, claimed); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("old worker acknowledged another lease")
	}
	if err = s.RetryJob(ctx, second, time.Second); err != nil {
		t.Fatal(err)
	}
	var status string
	if err = pool.QueryRow(ctx, `SELECT status FROM background_jobs WHERE id=$1`, id).Scan(&status); err != nil || status != "failed" {
		t.Fatal("attempt limit not enforced")
	}
}
