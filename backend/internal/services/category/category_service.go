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
	RenameCategory(context.Context, string, string, string) (domain.Category, error)
	SetCategoryColor(context.Context, string, string, string) (domain.Category, error)
	DeleteCategory(context.Context, string, string) error
}

var colorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

type CategoryService struct{ repository CategoryRepository }

func NewCategories(repository CategoryRepository) *CategoryService {
	return &CategoryService{repository: repository}
}

func (s *CategoryService) List(ctx context.Context, userID string) ([]domain.Category, error) {
	return s.repository.Categories(ctx, userID)
}

func (s *CategoryService) Create(ctx context.Context, userID string, input domain.Category) (domain.Category, error) {
	input.Name = strings.TrimSpace(input.Name)
	if input.Color == "" {
		input.Color = "#0F766E"
	}
	if len(input.Name) < 1 || len(input.Name) > 80 ||
		(input.Kind != "expense" && input.Kind != "income") ||
		!colorPattern.MatchString(input.Color) {
		return domain.Category{}, domain.ErrInvalid
	}
	return s.repository.CreateCategory(ctx, userID, input)
}

func (s *CategoryService) Rename(ctx context.Context, userID, id, name string) (domain.Category, error) {
	name = strings.TrimSpace(name)
	if len(name) < 1 || len(name) > 80 {
		return domain.Category{}, domain.ErrInvalid
	}
	return s.repository.RenameCategory(ctx, userID, id, name)
}

func (s *CategoryService) SetColor(ctx context.Context, userID, id, color string) (domain.Category, error) {
	if !colorPattern.MatchString(color) {
		return domain.Category{}, domain.ErrInvalid
	}
	return s.repository.SetCategoryColor(ctx, userID, id, color)
}

func (s *CategoryService) Delete(ctx context.Context, userID, id string) error {
	if !domain.ValidID(userID) || !domain.ValidID(id) {
		return domain.ErrInvalid
	}
	return s.repository.DeleteCategory(ctx, userID, id)
}
