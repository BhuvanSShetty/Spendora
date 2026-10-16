package category

import (
	"context"
	"regexp"
	"strings"

	"expensetracker/internal/domain"
)

type CategoryRepository interface {
	Categories(context.Context, string) ([]domain.Category, error)
	CreateCategory(context.Context, string, domain.Category) (domain.Category, error)
}

type CategoryService struct { repository CategoryRepository }

func NewCategories(repository CategoryRepository) *CategoryService {
	return &CategoryService{repository: repository}
}

func (s *CategoryService) List(ctx context.Context, userID string) ([]domain.Category, error) {
	return s.repository.Categories(ctx, userID)
}

func (s *CategoryService) Create(ctx context.Context, userID string, input domain.Category) (domain.Category, error) {
	input.Name = strings.TrimSpace(input.Name)
	if input.Color == "" { input.Color = "#0F766E" }
	if len(input.Name) < 1 || len(input.Name) > 80 ||
		(input.Kind != "expense" && input.Kind != "income") ||
		!regexp.MustCompile(`^#[0-9a-fA-F]{6}$`).MatchString(input.Color) {
		return domain.Category{}, domain.ErrInvalid
	}
	return s.repository.CreateCategory(ctx, userID, input)
}
