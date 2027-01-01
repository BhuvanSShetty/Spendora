package api

import (
	"context"
	"expensetracker/internal/config"
	accountscontroller "expensetracker/internal/controllers/account"
	budgetscontroller "expensetracker/internal/controllers/budget"
	capturescontroller "expensetracker/internal/controllers/capture"
	capturecredentialscontroller "expensetracker/internal/controllers/capture_credential"
	categoriescontroller "expensetracker/internal/controllers/category"
	dashboardcontroller "expensetracker/internal/controllers/dashboard"
	loanscontroller "expensetracker/internal/controllers/loan"
	transactionscontroller "expensetracker/internal/controllers/transaction"
	userscontroller "expensetracker/internal/controllers/user"
	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	store "expensetracker/internal/repositories"
	"expensetracker/internal/routes"
	"expensetracker/internal/secure"
	accountsservice "expensetracker/internal/services/account"
	budgetsservice "expensetracker/internal/services/budget"
	capturesservice "expensetracker/internal/services/capture"
	capturecredentialsservice "expensetracker/internal/services/capture_credential"
	categoriesservice "expensetracker/internal/services/category"
	dashboardservice "expensetracker/internal/services/dashboard"
	loansservice "expensetracker/internal/services/loan"
	transactionsservice "expensetracker/internal/services/transaction"
	usersservice "expensetracker/internal/services/user"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"
)

type Server struct {
	config       config.Config
	store        *store.Store
	usersService *usersservice.UserService
	captures     *capturesservice.CaptureService
	cipher       *secure.Cipher
	gmailSlots   chan struct{}
	router       http.Handler
	logger       *slog.Logger
	localUserID  string
	limiter      *Limiter
	schedulerMu  sync.RWMutex
	schedulerRun reminderSchedulerRun
	reminderWake chan struct{}
}

func New(c config.Config, db *store.Store, cipher *secure.Cipher, logger *slog.Logger, localUserID string, photos ...usersservice.PhotoStorage) *Server {
	responses := httpx.NewResponder(logger)
	captures := capturesservice.NewCapture(db, cipher)
	users := usersservice.NewUsers(db, photos...)
	categories := categoriesservice.NewCategories(db)
	accounts := accountsservice.NewAccounts(db)
	credentials := capturecredentialsservice.NewCaptureCredentials(db, captures)
	transactions := transactionsservice.NewTransactions(db)
	budgets := budgetsservice.NewBudgets(db)
	dashboard := dashboardservice.NewDashboard(db)
	router := routes.New(routes.Controllers{
		Users:              userscontroller.New(users, responses),
		Categories:         categoriescontroller.New(categories, responses),
		Accounts:           accountscontroller.New(accounts, responses),
		CaptureCredentials: capturecredentialscontroller.New(credentials, responses),
		Captures:           capturescontroller.New(captures, responses),
		Transactions:       transactionscontroller.New(transactions, responses),
		Budgets:            budgetscontroller.New(budgets, responses),
		Dashboard:          dashboardcontroller.New(dashboard, responses),
		Loans:              loanscontroller.New(loansservice.New(db), responses),
	})
	return &Server{
		config: c, store: db, usersService: users, captures: captures, cipher: cipher, gmailSlots: make(chan struct{}, 3), router: router,
		logger: logger, localUserID: localUserID,
		limiter:      &Limiter{entries: map[string]rateEntry{}},
		reminderWake: make(chan struct{}, 1),
	}
}

var writeJSON = httpx.JSON
var writeError = httpx.Error

func (s *Server) Handler() http.Handler {
	root := http.NewServeMux()
	root.HandleFunc("GET /health/live", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, map[string]string{"status": "alive"}) })
	root.HandleFunc("GET /health/ready", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := s.store.Pool.Ping(ctx); err != nil {
			writeError(w, 503, "not_ready", "Database unavailable.")
			return
		}
		writeJSON(w, 200, map[string]string{"status": "ready"})
	})
	root.HandleFunc("GET /health/cron", s.reminderSchedulerHealth)
	root.HandleFunc("GET /v1/auth/status", s.signInStatus)
	root.HandleFunc("GET /v1/integrations/gmail/callback", s.gmailCallback)
	root.Handle("GET /v1/integrations/gmail", s.authenticate(http.HandlerFunc(s.gmailStatus)))
	root.Handle("POST /v1/integrations/gmail/connect", s.authenticate(http.HandlerFunc(s.gmailConnect)))
	root.Handle("POST /v1/integrations/gmail/sync", s.authenticate(http.HandlerFunc(s.gmailSyncRequest)))
	root.Handle("DELETE /v1/integrations/gmail", s.authenticate(http.HandlerFunc(s.gmailDisconnect)))
	root.Handle("POST /v1/android/session", s.authenticate(http.HandlerFunc(s.createAndroidSession)))
	root.Handle("DELETE /v1/android/session", s.authenticate(http.HandlerFunc(s.revokeAndroidSession)))
	if s.config.Environment == "local" || s.config.AuthMode == "password" {
		root.HandleFunc("GET /v1/auth/session", s.restoreLocalSession)
		root.HandleFunc("POST /v1/auth/sign-in", s.localSignIn)
		root.HandleFunc("POST /v1/auth/register", s.localRegister)
		root.HandleFunc("POST /v1/auth/sign-out", s.localSignOut)
		root.HandleFunc("POST /v1/auth/forgot-password", s.requestPasswordReset)
		root.HandleFunc("POST /v1/auth/reset-password", s.resetPassword)
	}
	root.Handle("POST /v1/reminders/verification", s.authenticate(http.HandlerFunc(s.sendReminderVerification)))
	root.Handle("POST /v1/reminders/verification/confirm", s.authenticate(http.HandlerFunc(s.confirmReminderVerification)))
	root.Handle("POST /v1/reminders/test", s.authenticate(http.HandlerFunc(s.sendTestReminder)))
	root.Handle("GET /v1/reminders", s.authenticate(http.HandlerFunc(s.getReminderPreference)))
	root.Handle("PUT /v1/reminders", s.authenticate(http.HandlerFunc(s.putReminderPreference)))
	root.Handle("/v1/", s.authenticate(s.router))
	return s.middleware(root)
}

func (s *Server) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Request-ID", domain.NewID())
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		defer func() {
			if recover() != nil {
				s.logger.Error("request panic", "request_id", w.Header().Get("X-Request-ID"))
				writeError(w, 500, "internal_error", "The request could not be completed.")
			}
		}()
		origin := r.Header.Get("Origin")
		if s.config.Environment == "production" && s.config.AuthMode == "password" && strings.HasPrefix(r.URL.Path, "/v1/auth/") && r.Method == http.MethodPost && origin == "" {
			writeError(w, 403, "origin_forbidden", "Origin is required.")
			return
		}
		if origin != "" {
			w.Header().Add("Vary", "Origin")
			allowed := false
			for _, v := range s.config.CORSOrigins {
				if v == origin {
					allowed = true
					break
				}
			}
			if !allowed {
				writeError(w, 403, "origin_forbidden", "Origin is not allowed.")
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, If-Match")
			w.Header().Set("Access-Control-Expose-Headers", "ETag, Idempotent-Replay, X-Request-ID")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(204)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

type rateEntry struct {
	count  int
	window int64
}
type Limiter struct {
	mu      sync.Mutex
	entries map[string]rateEntry
	cleaned int64
}

// This per-process limiter is appropriate for the initial single-instance API.
// Replace with a shared limiter before scaling to multiple replicas.
func (l *Limiter) Allow(key string, now time.Time) bool {
	return l.allow(key, now, 120)
}

func (l *Limiter) allow(key string, now time.Time, limit int) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	window := now.Unix() / 60
	if l.cleaned != window {
		for key, v := range l.entries {
			if v.window < window {
				delete(l.entries, key)
			}
		}
		l.cleaned = window
	}
	e := l.entries[key]
	if e.window != window {
		e = rateEntry{window: window}
	}
	if e.count >= limit {
		return false
	}
	e.count++
	l.entries[key] = e
	return true
}
