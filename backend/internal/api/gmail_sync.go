package api

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"html"
	"net/http"
	"net/mail"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	"expensetracker/internal/parser"
	"github.com/jackc/pgx/v5"
)

// Only these bank domains are searched and accepted. Gmail's authentication
// results must also report DMARC pass for the actual From domain.
var gmailBankDomains = []string{
	"kotak.bank.in", "kotak.com", "hdfcbank.net", "hdfcbank.com",
	"sbi.co.in", "icicibank.com", "axisbank.com", "canarabank.com",
	"pnb.co.in", "bankofbaroda.com", "indusind.com", "idfcfirstbank.com",
	"ktkbank.com", "kbl.bank.in",
}

var (
	gmailDMARC      = regexp.MustCompile(`(?i)\bdmarc=pass\b[^;]*\bheader\.from=([a-z0-9.-]+)`)
	gmailHTMLHidden = regexp.MustCompile(`(?is)<(?:script|style)\b[^>]*>.*?</(?:script|style)>`)
	gmailHTMLTags   = regexp.MustCompile(`(?s)<[^>]*>`)
)

type gmailPart struct {
	MimeType string `json:"mimeType"`
	Body     struct {
		Data string `json:"data"`
	} `json:"body"`
	Parts []gmailPart `json:"parts"`
}

type gmailMessage struct {
	ID           string `json:"id"`
	InternalDate string `json:"internalDate"`
	Payload      struct {
		gmailPart
		Headers []struct {
			Name  string `json:"name"`
			Value string `json:"value"`
		} `json:"headers"`
	} `json:"payload"`
}

func bankDomain(domain string) bool {
	domain = strings.ToLower(strings.TrimSuffix(domain, "."))
	for _, root := range gmailBankDomains {
		if domain == root || strings.HasSuffix(domain, "."+root) {
			return true
		}
	}
	return false
}

func gmailPartText(part gmailPart, mime string) string {
	if part.MimeType == mime && part.Body.Data != "" {
		data, err := base64.RawURLEncoding.DecodeString(part.Body.Data)
		if err == nil && utf8.Valid(data) {
			return string(data)
		}
	}
	for _, child := range part.Parts {
		if text := gmailPartText(child, mime); text != "" {
			return text
		}
	}
	return ""
}

func bankEmailText(message gmailMessage) (string, string, bool) {
	var from, auth, subject string
	for _, h := range message.Payload.Headers {
		switch strings.ToLower(h.Name) {
		case "from":
			if from == "" {
				from = h.Value
			}
		case "authentication-results":
			if auth == "" {
				auth = h.Value
			}
		case "subject":
			subject = h.Value
		}
	}
	address, err := mail.ParseAddress(from)
	if err != nil || len(address.Address) > 100 {
		return "", "", false
	}
	parts := strings.Split(address.Address, "@")
	if len(parts) != 2 {
		return "", "", false
	}
	dom := strings.ToLower(parts[1])
	// Trust only the first Authentication-Results added by Gmail.
	match := gmailDMARC.FindStringSubmatch(auth)
	if !bankDomain(dom) || !strings.HasPrefix(strings.ToLower(strings.TrimSpace(auth)), "mx.google.com;") ||
		len(match) != 2 || strings.ToLower(match[1]) != dom {
		return "", "", false
	}
	body := gmailPartText(message.Payload.gmailPart, "text/plain")
	if body == "" {
		body = gmailPartText(message.Payload.gmailPart, "text/html")
		body = html.UnescapeString(gmailHTMLTags.ReplaceAllString(gmailHTMLHidden.ReplaceAllString(body, " "), " "))
	}
	body = strings.Join(strings.Fields(body), " ")
	// Remove generic bank footers before parsing the transaction.
	lower := strings.ToLower(body)
	for _, marker := range []string{"need assistance?", "warm regards,", "team kotak mahindra bank", "unsubscribe"} {
		if index := strings.Index(lower, marker); index >= 0 {
			body = strings.TrimSpace(body[:index])
			lower = strings.ToLower(body)
		}
	}
	if _, ignored := parser.Ignored(subject + " " + body); ignored {
		return "", "", false
	}
	if len(body) == 0 || len(body) > 8192 || !strings.ContainsAny(body, "₹") &&
		!strings.Contains(strings.ToLower(body), "rs") && !strings.Contains(strings.ToLower(body), "inr") {
		return "", "", false
	}
	return address.Address, body, true
}

func gmailEventID(user, email, messageID string) string {
	digest := sha256.Sum256([]byte("spendora-gmail:" + user + ":" + strings.ToLower(email) + ":" + messageID))
	b := digest[:16]
	b[6], b[8] = (b[6]&15)|64, (b[8]&63)|128
	h := hex.EncodeToString(b)
	return h[:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:]
}

func (s *Server) gmailSyncRequest(w http.ResponseWriter, r *http.Request) {
	if _, ok := loadGmailConfig(); !ok {
		writeError(w, 503, "gmail_unavailable", "Gmail connection is not configured.")
		return
	}
	started, err := s.startGmailSync(r.Context(), httpx.Actor(r).UserID)
	if err != nil {
		writeError(w, 503, "gmail_unavailable", "Could not start Gmail sync.")
		return
	}
	if !started {
		writeError(w, 409, "gmail_busy", "Gmail is disconnected or a sync is already running. Try again shortly.")
		return
	}
	writeJSON(w, 202, map[string]string{"status": "started"})
}

func (s *Server) startGmailSync(ctx context.Context, user string) (bool, error) {
	select {
	case s.gmailSlots <- struct{}{}:
	default:
		return false, nil
	}
	run := domain.NewID()
	var encrypted []byte
	var email string
	var last *time.Time
	var syncFrom time.Time
	err := s.store.Pool.QueryRow(ctx, `UPDATE gmail_connections SET sync_until=now()+interval '3 minutes',
		sync_run=$2,sync_error='' WHERE user_id=$1 AND (sync_until IS NULL OR sync_until<now())
		RETURNING refresh_token,last_sync_at,email,sync_from`, user, run).Scan(&encrypted, &last, &email, &syncFrom)
	if err != nil {
		<-s.gmailSlots
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	go func() {
		defer func() { <-s.gmailSlots }()
		work, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
		defer cancel()
		started := time.Now()
		err := s.syncGmail(work, user, email, run, encrypted, last, syncFrom)
		message := ""
		if err != nil {
			message = "Gmail sync failed. Try again or reconnect Gmail."
		}
		finish, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		if err == nil {
			_, _ = s.store.Pool.Exec(finish, `UPDATE gmail_connections SET last_sync_at=$3,
				sync_until=NULL,sync_run=NULL,sync_error='' WHERE user_id=$1 AND sync_run=$2`, user, run, started)
		} else {
			_, _ = s.store.Pool.Exec(finish, `UPDATE gmail_connections SET sync_until=NULL,
				sync_run=NULL,sync_error=$3 WHERE user_id=$1 AND sync_run=$2`, user, run, message)
		}
	}()
	return true, nil
}

func (s *Server) syncGmail(ctx context.Context, user, email, run string, encrypted []byte, last *time.Time, syncFrom time.Time) error {
	c, ok := loadGmailConfig()
	if !ok {
		return errors.New("Gmail not configured")
	}
	refresh, err := s.cipher.Decrypt(encrypted, "gmail-refresh:"+user)
	if err != nil {
		return err
	}
	tokens, err := gmailToken(ctx, c, url.Values{"grant_type": {"refresh_token"}, "refresh_token": {string(refresh)}})
	if err != nil {
		return err
	}
	since := syncFrom
	if last != nil {
		if overlap := last.Add(-24 * time.Hour); overlap.After(since) {
			since = overlap
		}
	}
	terms := make([]string, 0, len(gmailBankDomains))
	for _, domain := range gmailBankDomains {
		terms = append(terms, "from:"+domain)
	}
	query := fmt.Sprintf("after:%d {%s}", since.Unix(), strings.Join(terms, " "))
	page := ""
	for n := 0; n < 50; n++ {
		params := url.Values{"q": {query}, "maxResults": {"100"}}
		if page != "" {
			params.Set("pageToken", page)
		}
		var list struct {
			Messages []struct {
				ID string `json:"id"`
			} `json:"messages"`
			Next string `json:"nextPageToken"`
		}
		if err := gmailGet(ctx, tokens.AccessToken, "messages?"+params.Encode(), &list); err != nil {
			return err
		}
		for _, item := range list.Messages {
			var seen, active bool
			if err := s.store.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM gmail_processed_messages WHERE user_id=$1 AND message_id=$2),
				EXISTS(SELECT 1 FROM gmail_connections WHERE user_id=$1 AND sync_run=$3 AND sync_until>now())`,
				user, item.ID, run).Scan(&seen, &active); err != nil {
				return err
			}
			if !active {
				return errors.New("sync cancelled")
			}
			if seen {
				continue
			}
			var message gmailMessage
			if err := gmailGet(ctx, tokens.AccessToken, "messages/"+url.PathEscape(item.ID)+"?format=full", &message); err != nil {
				return err
			}
			sender, body, accepted := bankEmailText(message)
			if accepted {
				var active bool
				if err := s.store.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM gmail_connections
					WHERE user_id=$1 AND sync_run=$2 AND sync_until>now())`, user, run).Scan(&active); err != nil {
					return err
				}
				if !active {
					return errors.New("sync cancelled")
				}
				millis, err := strconv.ParseInt(message.InternalDate, 10, 64)
				if err != nil {
					return err
				}
				received := time.UnixMilli(millis)
				input := domain.CaptureInput{ClientEventID: gmailEventID(user, email, item.ID), Sender: sender, Message: body, MessageReceivedAt: received}
				if _, _, err := s.captures.SubmitGmail(ctx, user, input); err != nil {
					return err
				}
			}
			if _, err := s.store.Pool.Exec(ctx, `INSERT INTO gmail_processed_messages(user_id,message_id)
				SELECT user_id,$2 FROM gmail_connections WHERE user_id=$1 AND sync_run=$3
				ON CONFLICT DO NOTHING`, user, item.ID, run); err != nil {
				return err
			}
		}
		page = list.Next
		if page == "" {
			return nil
		}
	}
	return errors.New("too many Gmail messages in sync window")
}

// The process may sleep on a free hosting tier. The manual sync remains
// available whenever the API is awake.
func (s *Server) RunGmailScheduler(ctx context.Context) {
	if _, ok := loadGmailConfig(); !ok {
		return
	}
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			rows, err := s.store.Pool.Query(ctx, `SELECT user_id::text FROM gmail_connections
				WHERE (last_sync_at IS NULL OR last_sync_at<now()-interval '1 hour')
				AND (sync_until IS NULL OR sync_until<now()) ORDER BY last_sync_at NULLS FIRST LIMIT 50`)
			if err != nil {
				continue
			}
			var users []string
			for rows.Next() {
				var user string
				if rows.Scan(&user) == nil {
					users = append(users, user)
				}
			}
			rows.Close()
			for _, user := range users {
				_, _ = s.startGmailSync(ctx, user)
			}
		}
	}
}
