package api

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"expensetracker/internal/config"
	"expensetracker/internal/httpx"
	"github.com/jackc/pgx/v5"
)

const gmailStateCookie = "spendora_gmail_oauth"

type gmailConfig struct {
	clientID, secret, redirect, origin string
}

func loadGmailConfig() (gmailConfig, bool) {
	origin := passwordResetOrigin()
	id, err := config.Secret("GMAIL_OAUTH_CLIENT_ID")
	if err != nil {
		return gmailConfig{}, false
	}
	secret, err := config.Secret("GMAIL_OAUTH_CLIENT_SECRET")
	if err != nil || origin == "" || id == "" || secret == "" {
		return gmailConfig{}, false
	}
	return gmailConfig{id, secret, origin + "/api/v1/integrations/gmail/callback", origin}, true
}

func randomURLToken() (string, error) {
	var b [32]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b[:]), nil
}

func gmailCookie(w http.ResponseWriter, c gmailConfig, value string, age int) {
	http.SetCookie(w, &http.Cookie{
		Name: gmailStateCookie, Value: value, Path: "/", MaxAge: age,
		HttpOnly: true, Secure: strings.HasPrefix(c.origin, "https://"), SameSite: http.SameSiteLaxMode,
	})
}

func (s *Server) gmailConnect(w http.ResponseWriter, r *http.Request) {
	c, ok := loadGmailConfig()
	if !ok {
		writeError(w, 503, "gmail_unavailable", "Gmail connection is not configured.")
		return
	}
	user := httpx.Actor(r).UserID
	if !s.limiter.allow("gmail-connect:"+user, time.Now(), 5) {
		writeError(w, 429, "rate_limited", "Please try again in a minute.")
		return
	}
	var input struct {
		ImportHistory bool `json:"import_history"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}
	state, err := randomURLToken()
	if err != nil {
		writeError(w, 503, "gmail_unavailable", "Could not start Gmail connection.")
		return
	}
	verifier, err := randomURLToken()
	if err != nil {
		writeError(w, 503, "gmail_unavailable", "Could not start Gmail connection.")
		return
	}
	encrypted, err := s.cipher.Encrypt([]byte(verifier), "gmail-state:"+user)
	if err != nil {
		writeError(w, 503, "gmail_unavailable", "Could not start Gmail connection.")
		return
	}
	digest := sha256.Sum256([]byte(state))
	_, err = s.store.Pool.Exec(r.Context(), `WITH expired AS (DELETE FROM gmail_oauth_states WHERE expires_at<=now())
		INSERT INTO gmail_oauth_states(state_hash,user_id,verifier,expires_at,import_history) VALUES($1,$2,$3,now()+interval '10 minutes',$4)`,
		digest[:], user, encrypted, input.ImportHistory)
	if err != nil {
		writeError(w, 503, "gmail_unavailable", "Could not start Gmail connection.")
		return
	}
	challenge := sha256.Sum256([]byte(verifier))
	q := url.Values{
		"client_id": {c.clientID}, "redirect_uri": {c.redirect}, "response_type": {"code"},
		"scope": {"https://www.googleapis.com/auth/gmail.readonly"}, "access_type": {"offline"},
		"prompt": {"consent"}, "state": {state}, "code_challenge_method": {"S256"},
		"code_challenge": {base64.RawURLEncoding.EncodeToString(challenge[:])},
	}
	gmailCookie(w, c, state, 600)
	writeJSON(w, 200, map[string]string{"url": "https://accounts.google.com/o/oauth2/v2/auth?" + q.Encode()})
}

type gmailTokens struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
}

var gmailHTTP = &http.Client{
	Timeout:       12 * time.Second,
	CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse },
}

func gmailToken(ctx context.Context, c gmailConfig, form url.Values) (gmailTokens, error) {
	form.Set("client_id", c.clientID)
	form.Set("client_secret", c.secret)
	req, err := http.NewRequestWithContext(ctx, "POST", "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
	if err != nil {
		return gmailTokens{}, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := gmailHTTP.Do(req)
	if err != nil {
		return gmailTokens{}, errors.New("Google token request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return gmailTokens{}, errors.New("Google authorization expired or was denied")
	}
	var tokens gmailTokens
	if json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&tokens) != nil || tokens.AccessToken == "" {
		return gmailTokens{}, errors.New("invalid Google token response")
	}
	return tokens, nil
}

func gmailGet(ctx context.Context, token, path string, out any) error {
	req, err := http.NewRequestWithContext(ctx, "GET", "https://gmail.googleapis.com/gmail/v1/users/me/"+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := gmailHTTP.Do(req)
	if err != nil {
		return errors.New("Gmail request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("Gmail returned status %d", resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(out)
}

func (s *Server) gmailCallback(w http.ResponseWriter, r *http.Request) {
	c, ok := loadGmailConfig()
	if !ok {
		writeError(w, 503, "gmail_unavailable", "Gmail connection is not configured.")
		return
	}
	fail := func() { http.Redirect(w, r, c.origin+"/connections?gmail=error", http.StatusSeeOther) }
	state := r.URL.Query().Get("state")
	cookie, err := r.Cookie(gmailStateCookie)
	gmailCookie(w, c, "", -1)
	if err != nil || len(state) != 43 || subtle.ConstantTimeCompare([]byte(state), []byte(cookie.Value)) != 1 {
		fail()
		return
	}
	digest := sha256.Sum256([]byte(state))
	var user string
	var encrypted []byte
	var importHistory bool
	err = s.store.Pool.QueryRow(r.Context(), `DELETE FROM gmail_oauth_states
		WHERE state_hash=$1 AND expires_at>now() RETURNING user_id::text,verifier,import_history`, digest[:]).Scan(&user, &encrypted, &importHistory)
	if err != nil || r.URL.Query().Get("code") == "" || r.URL.Query().Get("error") != "" {
		fail()
		return
	}
	verifier, err := s.cipher.Decrypt(encrypted, "gmail-state:"+user)
	if err != nil {
		fail()
		return
	}
	tokens, err := gmailToken(r.Context(), c, url.Values{
		"grant_type": {"authorization_code"}, "code": {r.URL.Query().Get("code")},
		"redirect_uri": {c.redirect}, "code_verifier": {string(verifier)},
	})
	if err != nil || tokens.RefreshToken == "" {
		fail()
		return
	}
	var profile struct {
		Email string `json:"emailAddress"`
	}
	if gmailGet(r.Context(), tokens.AccessToken, "profile", &profile) != nil || profile.Email == "" {
		fail()
		return
	}
	refresh, err := s.cipher.Encrypt([]byte(tokens.RefreshToken), "gmail-refresh:"+user)
	if err != nil {
		fail()
		return
	}
	// A new authorization replaces the previous mailbox and its message IDs.
	tx, err := s.store.Pool.Begin(r.Context())
	if err != nil {
		fail()
		return
	}
	defer tx.Rollback(context.Background())
	_, err = tx.Exec(r.Context(), `DELETE FROM gmail_connections WHERE user_id=$1`, user)
	if err == nil {
		_, err = tx.Exec(r.Context(), `INSERT INTO gmail_connections(user_id,email,refresh_token,sync_from)
			VALUES($1,$2,$3,CASE WHEN $4 THEN now()-interval '30 days' ELSE now() END)`,
			user, profile.Email, refresh, importHistory)
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		fail()
		return
	}
	_, _ = s.startGmailSync(r.Context(), user)
	http.Redirect(w, r, c.origin+"/connections?gmail=connected", http.StatusSeeOther)
}

func (s *Server) gmailStatus(w http.ResponseWriter, r *http.Request) {
	_, configured := loadGmailConfig()
	var email, syncError string
	var last, until *time.Time
	err := s.store.Pool.QueryRow(r.Context(), `SELECT email,last_sync_at,sync_until,sync_error
		FROM gmail_connections WHERE user_id=$1`, httpx.Actor(r).UserID).Scan(&email, &last, &until, &syncError)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		writeError(w, 503, "gmail_unavailable", "Could not load Gmail connection.")
		return
	}
	writeJSON(w, 200, map[string]any{
		"configured": configured, "connected": email != "", "email": email,
		"last_sync_at": last, "syncing": until != nil && until.After(time.Now()), "sync_error": syncError,
	})
}

func (s *Server) gmailDisconnect(w http.ResponseWriter, r *http.Request) {
	user := httpx.Actor(r).UserID
	var encrypted []byte
	err := s.store.Pool.QueryRow(r.Context(), `DELETE FROM gmail_connections WHERE user_id=$1 RETURNING refresh_token`, user).Scan(&encrypted)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		writeError(w, 503, "gmail_unavailable", "Could not disconnect Gmail.")
		return
	}
	// Remove local access immediately even if Google's revocation endpoint is down.
	revoked := false
	if len(encrypted) > 0 {
		if token, e := s.cipher.Decrypt(encrypted, "gmail-refresh:"+user); e == nil {
			ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
			defer cancel()
			req, e := http.NewRequestWithContext(ctx, "POST", "https://oauth2.googleapis.com/revoke", strings.NewReader(url.Values{"token": {string(token)}}.Encode()))
			if e == nil {
				req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
				if resp, e := gmailHTTP.Do(req); e == nil {
					revoked = resp.StatusCode == 200
					resp.Body.Close()
				}
			}
		}
	}
	writeJSON(w, 200, map[string]bool{"disconnected": true, "google_revoked": revoked})
}
