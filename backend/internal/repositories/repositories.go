// Package repositories assembles feature-specific PostgreSQL repositories.
package repositories

import (
	"context"
	"expensetracker/internal/domain"
	"github.com/jackc/pgx/v5/pgxpool"
	usersrepo "expensetracker/internal/repositories/user"
	categoriesrepo "expensetracker/internal/repositories/category"
	accountsrepo "expensetracker/internal/repositories/account"
	transactionsrepo "expensetracker/internal/repositories/transaction"
	capturesrepo "expensetracker/internal/repositories/capture"
	capturecredentialsrepo "expensetracker/internal/repositories/capture_credential"
	budgetsrepo "expensetracker/internal/repositories/budget"
	dashboardrepo "expensetracker/internal/repositories/dashboard"
	subscriptionsrepo "expensetracker/internal/repositories/subscription"
	jobsrepo "expensetracker/internal/repositories/job"
)

type UserRepository = usersrepo.Repository
type CategoryRepository = categoriesrepo.Repository
type AccountRepository = accountsrepo.Repository
type TransactionRepository = transactionsrepo.Repository
type CaptureRepository = capturesrepo.Repository
type CaptureCredentialRepository = capturecredentialsrepo.Repository
type BudgetRepository = budgetsrepo.Repository
type DashboardRepository = dashboardrepo.Repository
type SubscriptionRepository = subscriptionsrepo.Repository
type JobRepository = jobsrepo.Repository

type Store struct {
	Pool *pgxpool.Pool
	*UserRepository
	*CategoryRepository
	*AccountRepository
	*TransactionRepository
	*CaptureRepository
	*CaptureCredentialRepository
	*BudgetRepository
	*DashboardRepository
	*SubscriptionRepository
	*JobRepository
}

func New(pool *pgxpool.Pool) *Store {
	return &Store{
		Pool: pool,
		UserRepository: &usersrepo.Repository{Pool: pool},
		CategoryRepository: &categoriesrepo.Repository{Pool: pool},
		AccountRepository: &accountsrepo.Repository{Pool: pool},
		TransactionRepository: &transactionsrepo.Repository{Pool: pool},
		CaptureRepository: &capturesrepo.Repository{Pool: pool},
		CaptureCredentialRepository: &capturecredentialsrepo.Repository{Pool: pool},
		BudgetRepository: &budgetsrepo.Repository{Pool: pool},
		DashboardRepository: &dashboardrepo.Repository{Pool: pool},
		SubscriptionRepository: &subscriptionsrepo.Repository{Pool: pool},
		JobRepository: &jobsrepo.Repository{Pool: pool},
	}
}

func (s *Store) EnsureLocalUser(ctx context.Context) (domain.User, error) {
	user, err := s.Identity(ctx, "local", "local-owner")
	if err != nil { return user, err }
	allowed, err := s.CanCapture(ctx, user.ID)
	if err != nil { return user, err }
	if !allowed { err = s.GrantCapture(ctx, user.ID, "local", 30) }
	return user, err
}

type Credential = domain.CaptureCredential
type TransactionFilter = domain.TransactionFilter
type TransactionPage = domain.TransactionPage
