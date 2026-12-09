package config

import (
	"os"
	"path/filepath"
	"testing"
)

func clearEnvironment(t *testing.T) {
	t.Helper()
	for _, name := range []string{"APP_ENV", "DATABASE_URL", "DATABASE_URL_FILE", "CAPTURE_ENCRYPTION_KEY", "CAPTURE_ENCRYPTION_KEY_FILE", "DEV_ACCESS_TOKEN", "DEV_ACCESS_TOKEN_FILE", "JWT_ISSUER", "JWT_AUDIENCE", "JWT_PUBLIC_KEY_FILE", "CORS_ORIGINS"} {
		t.Setenv(name, "")
	}
}

func TestLocalConfigIsExplicit(t *testing.T) {
	clearEnvironment(t)
	t.Setenv("APP_ENV", "local")
	t.Setenv("DATABASE_URL", "postgres://example/db")
	t.Setenv("CAPTURE_ENCRYPTION_KEY", LocalEncryptionKey)
	t.Setenv("DEV_ACCESS_TOKEN", "local-development-token-change-before-sharing")
	if _, err := Load(); err != nil {
		t.Fatal(err)
	}
	t.Setenv("APP_ENV", "production")
	if _, err := Load(); err == nil {
		t.Fatal("production accepted development defaults")
	}
}

func TestFileSecrets(t *testing.T) {
	clearEnvironment(t)
	file := filepath.Join(t.TempDir(), "database_url")
	if err := os.WriteFile(file, []byte("postgres://example/db\n"), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("DATABASE_URL_FILE", file)
	if value, err := Secret("DATABASE_URL"); err != nil || value != "postgres://example/db" {
		t.Fatal("secret file read failed")
	}
	t.Setenv("DATABASE_URL", "other")
	if _, err := Secret("DATABASE_URL"); err == nil {
		t.Fatal("ambiguous secrets accepted")
	}
}

func TestProductionPasswordConfig(t *testing.T) {
	clearEnvironment(t)
	t.Setenv("APP_ENV", "production")
	t.Setenv("AUTH_MODE", "password")
	t.Setenv("DATABASE_URL", "postgres://example/db?sslmode=verify-full")
	t.Setenv("CAPTURE_ENCRYPTION_KEY", "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=")
	t.Setenv("SESSION_SIGNING_KEY", "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=")
	t.Setenv("CORS_ORIGINS", "https://spendora.example")
	if _, err := Load(); err != nil {
		t.Fatal(err)
	}
	t.Setenv("SESSION_SIGNING_KEY", "short")
	if _, err := Load(); err == nil {
		t.Fatal("accepted weak session key")
	}
	t.Setenv("SESSION_SIGNING_KEY", "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=")
	t.Setenv("CORS_ORIGINS", "")
	if _, err := Load(); err == nil {
		t.Fatal("accepted missing allowed origin")
	}
}
