package config

import (
	"crypto/rsa"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

const LocalEncryptionKey = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8="

type Config struct {
	Environment       string
	AuthMode          string
	SessionSigningKey string
	ListenAddr        string
	DatabaseURL       string
	DevAccessToken    string
	EncryptionKey     []byte
	JWTIssuer         string
	JWTAudience       string
	JWTPublicKey      *rsa.PublicKey
	CORSOrigins       []string
}

// Secret supports either NAME or NAME_FILE, never both. Errors do not expose values.
func Secret(name string) (string, error) {
	value, file := os.Getenv(name), os.Getenv(name+"_FILE")
	if value != "" && file != "" {
		return "", fmt.Errorf("set only %s or %s_FILE", name, name)
	}
	if file != "" {
		b, err := os.ReadFile(file)
		if err != nil {
			return "", fmt.Errorf("read %s_FILE: %w", name, err)
		}
		value = strings.TrimSpace(string(b))
	}
	return value, nil
}

func LoadDatabase() (string, string, error) {
	env := os.Getenv("APP_ENV")
	if env == "" {
		env = "production"
	}
	if env != "local" && env != "production" {
		return "", "", errors.New("APP_ENV must be local or production")
	}
	dsn, err := Secret("DATABASE_URL")
	if err != nil {
		return "", "", err
	}
	if dsn == "" {
		return "", "", errors.New("DATABASE_URL or DATABASE_URL_FILE is required")
	}
	return env, dsn, nil
}

func Load() (Config, error) {
	var c Config
	var err error
	c.Environment, c.DatabaseURL, err = LoadDatabase()
	if err != nil {
		return c, err
	}
	c.ListenAddr = os.Getenv("LISTEN_ADDR")
	if c.ListenAddr == "" {
		c.ListenAddr = ":8080"
	}
	key, err := Secret("CAPTURE_ENCRYPTION_KEY")
	if err != nil {
		return c, err
	}
	c.EncryptionKey, err = base64.StdEncoding.DecodeString(key)
	if err != nil || len(c.EncryptionKey) != 32 {
		return c, errors.New("CAPTURE_ENCRYPTION_KEY must be a base64-encoded 32-byte key")
	}
	if c.Environment == "production" && key == LocalEncryptionKey {
		return c, errors.New("production requires a new encryption key")
	}
	for _, origin := range strings.Split(os.Getenv("CORS_ORIGINS"), ",") {
		origin = strings.TrimSpace(origin)
		if origin == "" {
			continue
		}
		if origin == "*" || (c.Environment == "production" && !strings.HasPrefix(origin, "https://")) {
			return c, errors.New("configure explicit HTTPS CORS origins in production")
		}
		c.CORSOrigins = append(c.CORSOrigins, origin)
	}
	if c.Environment == "local" {
		c.DevAccessToken, err = Secret("DEV_ACCESS_TOKEN")
		if err != nil {
			return c, err
		}
		if len(c.DevAccessToken) < 32 {
			return c, errors.New("local DEV_ACCESS_TOKEN must have at least 32 characters")
		}
		return c, nil
	}
	c.AuthMode = os.Getenv("AUTH_MODE")
	if c.AuthMode == "password" {
		c.SessionSigningKey, err = Secret("SESSION_SIGNING_KEY")
		if err != nil {
			return c, err
		}
		decoded, decodeErr := base64.StdEncoding.DecodeString(c.SessionSigningKey)
		if decodeErr != nil || len(decoded) < 32 {
			return c, errors.New("SESSION_SIGNING_KEY must be base64 encoded and at least 32 bytes")
		}
		if len(c.CORSOrigins) == 0 {
			return c, errors.New("password authentication requires explicit HTTPS CORS origins")
		}
		if os.Getenv("DEV_ACCESS_TOKEN") != "" || os.Getenv("DEV_ACCESS_TOKEN_FILE") != "" {
			return c, errors.New("development authentication is forbidden in production")
		}
		return c, nil
	}
	if c.AuthMode != "" && c.AuthMode != "external" {
		return c, errors.New("AUTH_MODE must be password or external")
	}
	if os.Getenv("DEV_ACCESS_TOKEN") != "" || os.Getenv("DEV_ACCESS_TOKEN_FILE") != "" {
		return c, errors.New("development authentication is forbidden in production")
	}
	c.JWTIssuer, c.JWTAudience = os.Getenv("JWT_ISSUER"), os.Getenv("JWT_AUDIENCE")
	if !strings.HasPrefix(c.JWTIssuer, "https://") || c.JWTAudience == "" {
		return c, errors.New("production JWT_ISSUER (HTTPS) and JWT_AUDIENCE are required")
	}
	publicKey, err := os.ReadFile(os.Getenv("JWT_PUBLIC_KEY_FILE"))
	if err != nil {
		return c, errors.New("read JWT_PUBLIC_KEY_FILE: public key is required")
	}
	c.JWTPublicKey, err = jwt.ParseRSAPublicKeyFromPEM(publicKey)
	if err != nil || c.JWTPublicKey.N.BitLen() < 2048 {
		return c, errors.New("JWT public key must be RSA, at least 2048 bits")
	}
	return c, nil
}
