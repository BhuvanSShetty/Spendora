package dashboard

import (
	"context"

	"expensetracker/internal/domain"
)

type DashboardRepository interface {
	Dashboard(context.Context, string, string) (domain.Dashboard, error)
}

type DashboardService struct{ repository DashboardRepository }

func NewDashboard(repository DashboardRepository) *DashboardService {
	return &DashboardService{repository: repository}
}

func (s *DashboardService) Get(ctx context.Context, userID, month string) (domain.Dashboard, error) {
	if !domain.ValidMonth(month) {
		return domain.Dashboard{}, domain.ErrInvalid
	}
	return s.repository.Dashboard(ctx, userID, month)
}
