//go:build integration

package user

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"expensetracker/internal/database"
	"expensetracker/internal/domain"
)

func TestProfilePhotoReferences(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if !strings.Contains(dsn, "_test") {
		t.Fatal("isolated test database required")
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
	repo := &Repository{Pool: pool}
	u, err := repo.Identity(ctx, "profile-photo-test", domain.NewID())
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(context.Background(), `DELETE FROM users WHERE id=$1`, u.ID)
	old, version, err := repo.SwapPhotoKey(ctx, u.ID, "first")
	if err != nil || old != "" || version != 1 {
		t.Fatalf("first: %q %d %v", old, version, err)
	}
	old, version, err = repo.SwapPhotoKey(ctx, u.ID, "second")
	if err != nil || old != "first" || version != 2 {
		t.Fatalf("replace: %q %d %v", old, version, err)
	}
	profile, err := repo.User(ctx, u.ID)
	if err != nil || profile.PhotoVersion != 2 {
		t.Fatalf("profile: %d %v", profile.PhotoVersion, err)
	}
	old, _, err = repo.SwapPhotoKey(ctx, u.ID, "")
	if err != nil || old != "second" {
		t.Fatalf("remove: %q %v", old, err)
	}
	profile, err = repo.User(ctx, u.ID)
	if err != nil || profile.PhotoVersion != 0 {
		t.Fatalf("removed profile: %d %v", profile.PhotoVersion, err)
	}
}
