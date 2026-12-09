package api

import (
	"context"
	"log/slog"
	"net/http"
	"sync"
	"time"
	"expensetracker/internal/config"
	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	"expensetracker/internal/routes"
	"expensetracker/internal/secure"
	store "expensetracker/internal/repositories"
	userscontroller "expensetracker/internal/controllers/user"
	usersservice "expensetracker/internal/services/user"
	categoriescontroller "expensetracker/internal/controllers/category"
	categoriesservice "expensetracker/internal/services/category"
	accountscontroller "expensetracker/internal/controllers/account"
	accountsservice "expensetracker/internal/services/account"
	capturecredentialscontroller "expensetracker/internal/controllers/capture_credential"
	capturecredentialsservice "expensetracker/internal/services/capture_credential"
	capturescontroller "expensetracker/internal/controllers/capture"
	capturesservice "expensetracker/internal/services/capture"
	transactionscontroller "expensetracker/internal/controllers/transaction"
	transactionsservice "expensetracker/internal/services/transaction"
	budgetscontroller "expensetracker/internal/controllers/budget"
	budgetsservice "expensetracker/internal/services/budget"
	dashboardcontroller "expensetracker/internal/controllers/dashboard"
	dashboardservice "expensetracker/internal/services/dashboard"
	loanscontroller "expensetracker/internal/controllers/loan"
	loansservice "expensetracker/internal/services/loan"
)

type Server struct {
	config config.Config
	store *store.Store
	usersService *usersservice.UserService
	router http.Handler
	logger *slog.Logger
	localUserID string
	limiter *Limiter
}

func New(c config.Config, db *store.Store, cipher *secure.Cipher, logger *slog.Logger, localUserID string) *Server {
	responses := httpx.NewResponder(logger)
	captures := capturesservice.NewCapture(db, cipher)
	users := usersservice.NewUsers(db)
	if c.Environment == "local" {
		captures.EnableLocalAccess()
		users.EnableLocalCapture()
	}
	categories := categoriesservice.NewCategories(db)
	accounts := accountsservice.NewAccounts(db)
	credentials := capturecredentialsservice.NewCaptureCredentials(db, captures)
	transactions := transactionsservice.NewTransactions(db)
	budgets := budgetsservice.NewBudgets(db)
	dashboard := dashboardservice.NewDashboard(db)
	router := routes.New(routes.Controllers{
		Users: userscontroller.New(users, responses),
		Categories: categoriescontroller.New(categories, responses),
		Accounts: accountscontroller.New(accounts, responses),
		CaptureCredentials: capturecredentialscontroller.New(credentials, responses),
		Captures: capturescontroller.New(captures, responses),
		Transactions: transactionscontroller.New(transactions, responses),
		Budgets: budgetscontroller.New(budgets, responses),
		Dashboard: dashboardcontroller.New(dashboard, responses),
		Loans: loanscontroller.New(loansservice.New(db), responses),
	})
	return &Server{
		config: c, store: db, usersService: users, router: router,
		logger: logger, localUserID: localUserID,
		limiter: &Limiter{entries: map[string]rateEntry{}},
	}
}

var writeJSON = httpx.JSON
var writeError = httpx.Error

func (s *Server) Handler() http.Handler {
	root:=http.NewServeMux()
	root.HandleFunc("GET /health/live",func(w http.ResponseWriter,r *http.Request){ writeJSON(w,200,map[string]string{"status":"alive"}) })
	root.HandleFunc("GET /health/ready",func(w http.ResponseWriter,r *http.Request){
		ctx,cancel:=context.WithTimeout(r.Context(),2*time.Second); defer cancel()
		if err:=s.store.Pool.Ping(ctx); err!=nil { writeError(w,503,"not_ready","Database unavailable."); return }
		writeJSON(w,200,map[string]string{"status":"ready"})
	})
	root.HandleFunc("GET /v1/auth/status", s.signInStatus)
	if s.config.Environment == "local" {
		root.HandleFunc("GET /v1/auth/session", s.restoreLocalSession)
		root.HandleFunc("POST /v1/auth/sign-in", s.localSignIn)
		root.HandleFunc("POST /v1/auth/register", s.localRegister)
		root.HandleFunc("POST /v1/auth/sign-out", s.localSignOut)
	}
	root.Handle("/v1/",s.authenticate(s.router))
	return s.middleware(root)
}


func (s *Server) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
		w.Header().Set("X-Request-ID",domain.NewID())
		w.Header().Set("X-Content-Type-Options","nosniff")
		w.Header().Set("Cache-Control","no-store")
		defer func(){ if recover()!=nil { s.logger.Error("request panic","request_id",w.Header().Get("X-Request-ID")); writeError(w,500,"internal_error","The request could not be completed.") } }()
		origin:=r.Header.Get("Origin")
		if origin!="" {
			w.Header().Add("Vary","Origin")
			allowed:=false
			for _,v:=range s.config.CORSOrigins { if v==origin { allowed=true; break } }
			if !allowed { writeError(w,403,"origin_forbidden","Origin is not allowed."); return }
			w.Header().Set("Access-Control-Allow-Origin",origin)
			w.Header().Set("Access-Control-Allow-Methods","GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers","Authorization, Content-Type, Idempotency-Key, If-Match")
			w.Header().Set("Access-Control-Expose-Headers","ETag, Idempotent-Replay, X-Request-ID")
		}
		if r.Method==http.MethodOptions { w.WriteHeader(204); return }
		ctx,cancel:=context.WithTimeout(r.Context(),10*time.Second); defer cancel()
		next.ServeHTTP(w,r.WithContext(ctx))
	})
}

type rateEntry struct { count int; window int64 }
type Limiter struct { mu sync.Mutex; entries map[string]rateEntry; cleaned int64 }

// This per-process limiter is appropriate for the initial single-instance API.
// Replace with a shared limiter before scaling to multiple replicas.
func (l *Limiter) Allow(key string,now time.Time) bool {
	return l.allow(key, now, 120)
}

func (l *Limiter) allow(key string, now time.Time, limit int) bool {
	l.mu.Lock(); defer l.mu.Unlock()
	window:=now.Unix()/60
	if l.cleaned!=window {
		for key,v:=range l.entries { if v.window<window { delete(l.entries,key) } }
		l.cleaned=window
	}
	e:=l.entries[key]
	if e.window!=window { e=rateEntry{window:window} }
	if e.count>=limit { return false }
	e.count++; l.entries[key]=e; return true
}
