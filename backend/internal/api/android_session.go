package api

import (
	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	"expensetracker/internal/secure"
	"net/http"
	"strings"
	"time"
)

// Android receives a capture-only credential, not an indefinitely valid account
// access token. The year-9999 expiry is a no-scheduled-expiry sentinel; users can
// revoke it from Connections or by signing out on the device.
func (s *Server) createAndroidSession(w http.ResponseWriter, r *http.Request) {
	p := httpx.Actor(r)
	if p.CredentialID != "" {
		writeError(w, 403, "insufficient_scope", "Sign in to create a device connection.")
		return
	}
	raw, _, err := secure.Token()
	if err != nil {
		writeError(w, 503, "device_unavailable", "Could not connect this device.")
		return
	}
	token := "et_android_" + strings.TrimPrefix(raw, "et_capture_")
	id := domain.NewID()
	expires := time.Date(9999, time.December, 31, 23, 59, 59, 0, time.UTC)
	_, err = s.store.Pool.Exec(r.Context(), `INSERT INTO capture_credentials
		(id,user_id,name,token_prefix,token_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6)`,
		id, p.UserID, "Android device", token[:19], secure.Hash(token), expires)
	if err != nil {
		writeError(w, 503, "device_unavailable", "Could not connect this device.")
		return
	}
	writeJSON(w, 201, map[string]string{"token": token, "credential_id": id, "scope": "capture:write"})
}

func (s *Server) revokeAndroidSession(w http.ResponseWriter, r *http.Request) {
	p := httpx.Actor(r)
	if p.CredentialID == "" {
		writeError(w, 403, "insufficient_scope", "Use the device connection to sign out.")
		return
	}
	if err := s.store.RevokeCredential(r.Context(), p.UserID, p.CredentialID); err != nil {
		writeError(w, 503, "sign_out_unavailable", "Could not sign out this device. Try again.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
