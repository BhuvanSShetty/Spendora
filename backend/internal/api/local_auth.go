package api

import (
	"context"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	localSessionPrefix   = "et_session_"
	localSessionCookie   = "spendora_local_session"
	localSessionLifetime = 7 * 24 * time.Hour
	localAccessLifetime  = 10 * time.Minute
)

func setLocalSessionCookie(w http.ResponseWriter, r *http.Request, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name:     localSessionCookie,
		Value:    value,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https",
		SameSite: http.SameSiteStrictMode,
	})
}

func validLocalSessionToken(token string) bool {
	return strings.HasPrefix(token, localSessionPrefix) && len(token) == len(localSessionPrefix)+43
}

func (s *Server) signInStatus(w http.ResponseWriter, r *http.Request) {
	local := s.config.Environment == "local" || s.config.AuthMode == "password"
	var setup bool
	if s.config.Environment == "local" {
		err := s.store.Pool.QueryRow(r.Context(), "SELECT NOT EXISTS(SELECT 1 FROM local_sign_in WHERE user_id=$1)", s.localUserID).Scan(&setup)
		if err != nil {
			writeError(w, 503, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
			return
		}
	}
	writeJSON(w, 200, map[string]bool{"local": local, "setup_required": setup})
}

type localCredentials struct {
	Email     string `json:"email"`
	Password  string `json:"password"`
	SetupCode string `json:"setup_code"`
}

func (s *Server) readLocalCredentials(w http.ResponseWriter, r *http.Request) (localCredentials, bool) {
	var input localCredentials
	if !s.limiter.allow("local-auth", time.Now(), 8) {
		w.Header().Set("Retry-After", "60")
		writeError(w, 429, "rate_limited", "Too many attempts. Try again in a minute.")
		return input, false
	}
	if !httpx.Decode(w, r, &input) {
		return input, false
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	address, err := mail.ParseAddress(input.Email)
	if err != nil || address.Address != input.Email || len(input.Email) > 254 || len(input.Password) == 0 || len(input.Password) > 1024 {
		writeError(w, 422, "invalid_credentials", "Enter a valid email address and password.")
		return input, false
	}
	return input, true
}

func (s *Server) localSignIn(w http.ResponseWriter, r *http.Request) {
	input, ok := s.readLocalCredentials(w, r)
	if !ok {
		return
	}
	var userID string
	var salt, expected []byte
	err := s.store.Pool.QueryRow(r.Context(), "SELECT user_id::text,salt,password_hash FROM local_sign_in WHERE email=$1", input.Email).Scan(&userID, &salt, &expected)
	if errors.Is(err, pgx.ErrNoRows) {
		salt = make([]byte, 32)
	} else if err != nil {
		writeError(w, 503, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	derived, err := pbkdf2.Key(sha256.New, input.Password, salt, 600000, 32)
	if err != nil {
		writeError(w, 500, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	if userID == "" || subtle.ConstantTimeCompare(derived, expected) != 1 {
		writeError(w, 401, "invalid_credentials", "The email or password is incorrect.")
		return
	}
	s.issueLocalSession(w, r, userID, expected)
}

func (s *Server) localRegister(w http.ResponseWriter, r *http.Request) {
	input, ok := s.readLocalCredentials(w, r)
	if !ok {
		return
	}
	if len(input.Password) < 12 {
		writeError(w, 422, "invalid_password", "Use a password of at least 12 characters.")
		return
	}
	claimWorkspace := input.SetupCode != ""
	if claimWorkspace && s.config.Environment != "local" {
		writeError(w, 422, "invalid_setup_code", "Setup codes are unavailable.")
		return
	}
	if claimWorkspace && subtle.ConstantTimeCompare([]byte(input.SetupCode), []byte(s.sessionSigningKey())) != 1 {
		writeError(w, 401, "invalid_setup_code", "The setup code is incorrect.")
		return
	}

	salt := make([]byte, 32)
	if _, err := rand.Read(salt); err != nil {
		writeError(w, 500, "registration_unavailable", "Registration is temporarily unavailable.")
		return
	}
	derived, err := pbkdf2.Key(sha256.New, input.Password, salt, 600000, 32)
	if err != nil {
		writeError(w, 500, "registration_unavailable", "Registration is temporarily unavailable.")
		return
	}

	ctx := r.Context()
	tx, err := s.store.Pool.Begin(ctx)
	if err != nil {
		writeError(w, 503, "registration_unavailable", "Registration is temporarily unavailable.")
		return
	}
	defer tx.Rollback(ctx)

	userID := s.localUserID
	if !claimWorkspace {
		userID = domain.NewID()
		_, err = tx.Exec(ctx, "INSERT INTO users(id,auth_issuer,auth_subject) VALUES($1,'spendora-local-password',$2)", userID, userID)
	}
	if err == nil {
		_, err = tx.Exec(ctx, "INSERT INTO local_sign_in(user_id,email,salt,password_hash) VALUES($1,$2,$3,$4)", userID, input.Email, salt, derived)
	}
	if err == nil {
		err = tx.Commit(ctx)
	}
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			writeError(w, 409, "account_exists", "That email is already registered or the existing workspace has been claimed.")
		} else {
			writeError(w, 503, "registration_unavailable", "Registration is temporarily unavailable.")
		}
		return
	}
	s.issueLocalSession(w, r, userID, derived)
}

func (s *Server) issueLocalSession(w http.ResponseWriter, r *http.Request, userID string, passwordHash []byte) {
	random := make([]byte, 32)
	if _, err := rand.Read(random); err != nil {
		writeError(w, 500, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	token := localSessionPrefix + base64.RawURLEncoding.EncodeToString(random)
	digest := sha256.Sum256([]byte(token))
	// Hold a shared lock on the current password while creating the session.
	// A concurrent password reset must either precede this check or revoke this session.
	result, err := s.store.Pool.Exec(r.Context(), `WITH active AS (
		SELECT user_id FROM local_sign_in WHERE user_id=$2 AND password_hash=$4 FOR SHARE
	), expired AS (DELETE FROM local_sessions WHERE expires_at <= now())
	INSERT INTO local_sessions(token_hash,user_id,expires_at) SELECT $1,user_id,$3 FROM active`,
		digest[:], userID, time.Now().Add(localSessionLifetime), passwordHash)
	if err != nil {
		writeError(w, 503, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	if result.RowsAffected() == 0 {
		writeError(w, 401, "invalid_credentials", "The email or password is incorrect.")
		return
	}
	claims := jwt.RegisteredClaims{
		Subject:   userID,
		ID:        token,
		Issuer:    "spendora-local",
		IssuedAt:  jwt.NewNumericDate(time.Now()),
		ExpiresAt: jwt.NewNumericDate(time.Now().Add(localSessionLifetime)),
	}
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(s.sessionSigningKey()))
	if err != nil {
		writeError(w, 500, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	access, err := s.signLocalAccess(userID, token)
	if err != nil {
		writeError(w, 500, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	setLocalSessionCookie(w, r, signed, int(localSessionLifetime/time.Second))
	writeJSON(w, 200, map[string]string{"access_token": access})
}

func (s *Server) restoreLocalSession(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie(localSessionCookie)
	if err != nil {
		writeError(w, 401, "unauthorized", "Sign in to your workspace.")
		return
	}
	claims := &jwt.RegisteredClaims{}
	parsed, err := jwt.ParseWithClaims(cookie.Value, claims, func(token *jwt.Token) (any, error) {
		return []byte(s.sessionSigningKey()), nil
	}, jwt.WithValidMethods([]string{"HS256"}), jwt.WithIssuer("spendora-local"), jwt.WithExpirationRequired(), jwt.WithIssuedAt())
	if err != nil || !parsed.Valid || !validLocalSessionToken(claims.ID) || claims.Subject == "" {
		setLocalSessionCookie(w, r, "", -1)
		writeError(w, 401, "unauthorized", "Your session has expired. Sign in again.")
		return
	}
	digest := sha256.Sum256([]byte(claims.ID))
	userID, err := s.localSessionUser(r.Context(), digest)
	if err == nil && userID != claims.Subject {
		err = pgx.ErrNoRows
	}
	if errors.Is(err, pgx.ErrNoRows) {
		setLocalSessionCookie(w, r, "", -1)
		writeError(w, 401, "unauthorized", "Your session has expired. Sign in again.")
		return
	}
	if err != nil {
		writeError(w, 503, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	access, err := s.signLocalAccess(userID, claims.ID)
	if err != nil {
		writeError(w, 500, "sign_in_unavailable", "Sign-in is temporarily unavailable.")
		return
	}
	writeJSON(w, 200, map[string]string{"access_token": access})
}

func (s *Server) localSignOut(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie(localSessionCookie)
	if err == nil {
		claims, err := s.parseLocalJWT(cookie.Value, "spendora-local")
		if err == nil {
			digest := sha256.Sum256([]byte(claims.ID))
			if _, err := s.store.Pool.Exec(r.Context(), "DELETE FROM local_sessions WHERE token_hash=$1", digest[:]); err != nil {
				writeError(w, 503, "sign_out_unavailable", "Could not end the server session. Try again.")
				return
			}
		}
	}
	setLocalSessionCookie(w, r, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) localSessionUser(ctx context.Context, digest [sha256.Size]byte) (string, error) {
	var userID string
	err := s.store.Pool.QueryRow(ctx, "SELECT user_id::text FROM local_sessions WHERE token_hash=$1 AND expires_at > now()", digest[:]).Scan(&userID)
	return userID, err
}

func (s *Server) signLocalAccess(userID, session string) (string, error) {
	claims := jwt.RegisteredClaims{
		Subject: userID, ID: session, Issuer: "spendora-local-access",
		IssuedAt:  jwt.NewNumericDate(time.Now()),
		ExpiresAt: jwt.NewNumericDate(time.Now().Add(localAccessLifetime)),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(s.sessionSigningKey()))
}

func (s *Server) parseLocalJWT(raw, issuer string) (*jwt.RegisteredClaims, error) {
	claims := &jwt.RegisteredClaims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(*jwt.Token) (any, error) {
		return []byte(s.sessionSigningKey()), nil
	}, jwt.WithValidMethods([]string{"HS256"}), jwt.WithIssuer(issuer), jwt.WithExpirationRequired(), jwt.WithIssuedAt())
	if err != nil || token == nil || !token.Valid || claims.Subject == "" || !validLocalSessionToken(claims.ID) {
		return nil, errors.New("invalid local token")
	}
	return claims, nil
}

func (s *Server) sessionSigningKey() string {
	if s.config.Environment == "local" {
		return s.config.DevAccessToken
	}
	return s.config.SessionSigningKey
}
