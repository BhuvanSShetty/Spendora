package api

import (
	"crypto/rsa"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"expensetracker/internal/httpx"
	"net/http"
	"strings"
	"time"

	"expensetracker/internal/domain"
	"github.com/golang-jwt/jwt/v5"
)

type principal = httpx.Principal

// Audience must identify this API resource, not an OAuth client ID. A single
// operator-configured RSA verification key is supported in this initial version.
func VerifyAccessToken(raw, issuer, audience string, key *rsa.PublicKey) (string, error) {
	if key == nil {
		return "", errors.New("verification key missing")
	}
	claims := &jwt.RegisteredClaims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(t *jwt.Token) (any, error) { return key, nil },
		jwt.WithValidMethods([]string{"RS256"}), jwt.WithIssuer(issuer), jwt.WithAudience(audience), jwt.WithExpirationRequired(), jwt.WithIssuedAt(), jwt.WithLeeway(30*time.Second))
	if err != nil || token == nil || !token.Valid || claims.Subject == "" {
		return "", errors.New("invalid access token")
	}
	return claims.Subject, nil
}

func (s *Server) authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Fields(r.Header.Get("Authorization"))
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || len(parts[1]) > 8192 {
			writeError(w, http.StatusUnauthorized, "unauthorized", "A valid bearer credential is required.")
			return
		}
		var p principal
		var err error
		switch {
		case strings.HasPrefix(parts[1], "et_capture_") || strings.HasPrefix(parts[1], "et_android_"):
			p.UserID, p.CredentialID, err = s.store.AuthenticateCapture(r.Context(), parts[1])
		case (s.config.Environment == "local" || s.config.AuthMode == "password") && strings.Count(parts[1], ".") == 2:
			var claims *jwt.RegisteredClaims
			claims, err = s.parseLocalJWT(parts[1], "spendora-local-access")
			if err == nil {
				digest := sha256.Sum256([]byte(claims.ID))
				p.UserID, err = s.localSessionUser(r.Context(), digest)
				if err == nil && p.UserID != claims.Subject {
					err = domain.ErrForbidden
				}
			}
		case s.config.Environment == "local":
			if subtle.ConstantTimeCompare([]byte(parts[1]), []byte(s.config.DevAccessToken)) != 1 {
				err = domain.ErrForbidden
			} else {
				p.UserID = s.localUserID
			}
		default:
			var subject string
			subject, err = VerifyAccessToken(parts[1], s.config.JWTIssuer, s.config.JWTAudience, s.config.JWTPublicKey)
			if err == nil {
				var u domain.User
				u, err = s.usersService.Identity(r.Context(), s.config.JWTIssuer, subject)
				p.UserID = u.ID
			}
		}
		if err != nil || p.UserID == "" {
			writeError(w, http.StatusUnauthorized, "unauthorized", "Credential is invalid, expired, or revoked.")
			return
		}
		if p.CredentialID != "" && !captureCredentialRoute(r) {
			writeError(w, http.StatusForbidden, "insufficient_scope", "This credential only permits capture submission and connection tests.")
			return
		}
		if !s.limiter.Allow(p.UserID, time.Now()) {
			w.Header().Set("Retry-After", "60")
			writeError(w, http.StatusTooManyRequests, "rate_limited", "Try again later using the same event ID.")
			return
		}
		next.ServeHTTP(w, r.WithContext(httpx.WithPrincipal(r.Context(), p)))
	})
}

// Capture keys may append remarks only to a capture created by the same key.
func captureCredentialRoute(r *http.Request) bool {
	if r.Method == http.MethodDelete && r.URL.Path == "/v1/android/session" {
		parts := strings.Fields(r.Header.Get("Authorization"))
		return len(parts) == 2 && strings.HasPrefix(parts[1], "et_android_")
	}
	if r.Method != http.MethodPost {
		return false
	}
	if r.URL.Path == "/v1/captures" || r.URL.Path == "/v1/capture-tests" {
		return true
	}
	parts := strings.Split(r.URL.Path, "/")
	return len(parts) == 5 && parts[1] == "v1" && parts[2] == "captures" && domain.ValidID(parts[3]) && parts[4] == "remarks"
}
