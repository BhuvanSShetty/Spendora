package category

import (
	"context"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"

	"expensetracker/internal/domain"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) Categories(ctx context.Context, userID string) ([]domain.Category, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id::text,name,kind,color FROM categories WHERE user_id=$1 ORDER BY name,id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []domain.Category{}
	for rows.Next() {
		var c domain.Category
		if err = rows.Scan(&c.ID, &c.Name, &c.Kind, &c.Color); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

func (s *Repository) CreateCategory(ctx context.Context, userID string, c domain.Category) (domain.Category, error) {
	c.ID = domain.NewID()
	_, err := s.Pool.Exec(ctx, `INSERT INTO categories(id,user_id,name,kind,color) VALUES($1,$2,$3,$4,$5)`, c.ID, userID, c.Name, c.Kind, c.Color)
	return c, shared.Translate(err)
}

func (s *Repository) RenameCategory(ctx context.Context, userID, id, name string) (domain.Category, error) {
	var c domain.Category
	err := s.Pool.QueryRow(ctx, `UPDATE categories SET name=$3 WHERE user_id=$1 AND id=$2
		RETURNING id::text,name,kind,color`, userID, id, name).Scan(&c.ID, &c.Name, &c.Kind, &c.Color)
	return c, shared.Translate(err)
}

func (s *Repository) SetCategoryColor(ctx context.Context, userID, id, color string) (domain.Category, error) {
	var c domain.Category
	err := s.Pool.QueryRow(ctx, `UPDATE categories SET color=$3 WHERE user_id=$1 AND id=$2
		RETURNING id::text,name,kind,color`, userID, id, color).Scan(&c.ID, &c.Name, &c.Kind, &c.Color)
	return c, shared.Translate(err)
}

// DeleteCategory detaches all historical transactions and removes every monthly
// budget atomically. The row lock blocks new references while the deletion runs.
func (s *Repository) DeleteCategory(ctx context.Context, userID, id string) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(context.Background())
	var found string
	if err = tx.QueryRow(ctx, `SELECT id::text FROM categories WHERE user_id=$1 AND id=$2 FOR UPDATE`, userID, id).Scan(&found); err != nil {
		return shared.Translate(err)
	}
	// Include soft-deleted rows because they still hold foreign-key references.
	if _, err = tx.Exec(ctx, `UPDATE transactions SET category_id=NULL, version=version+1, updated_at=now() WHERE user_id=$1 AND category_id=$2`, userID, id); err != nil {
		return shared.Translate(err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM budgets WHERE user_id=$1 AND category_id=$2`, userID, id); err != nil {
		return shared.Translate(err)
	}
	if _, err = tx.Exec(ctx, `DELETE FROM categories WHERE user_id=$1 AND id=$2`, userID, id); err != nil {
		return shared.Translate(err)
	}
	return shared.Translate(tx.Commit(ctx))
}
