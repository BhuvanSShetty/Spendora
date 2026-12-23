package user

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/png"
	"testing"

	"expensetracker/internal/domain"
)

type photoTestRepo struct {
	key     string
	version int64
}

func (r *photoTestRepo) User(context.Context, string) (domain.User, error) { return domain.User{}, nil }
func (r *photoTestRepo) Identity(context.Context, string, string) (domain.User, error) {
	return domain.User{}, nil
}
func (r *photoTestRepo) SetDisplayName(context.Context, string, string) (domain.User, error) {
	return domain.User{}, nil
}
func (r *photoTestRepo) PhotoKey(context.Context, string) (string, error) { return r.key, nil }
func (r *photoTestRepo) SwapPhotoKey(_ context.Context, _, key string) (string, int64, error) {
	old := r.key
	r.key = key
	r.version++
	return old, r.version, nil
}

type photoTestStore struct {
	objects map[string][]byte
	types   map[string]string
	fail    bool
}

func (s *photoTestStore) Put(_ context.Context, key string, data []byte, contentType string) error {
	if s.fail {
		return errors.New("unavailable")
	}
	s.objects[key] = append([]byte(nil), data...)
	s.types[key] = contentType
	return nil
}
func (s *photoTestStore) Get(_ context.Context, key string) ([]byte, string, error) {
	data, ok := s.objects[key]
	if !ok {
		return nil, "", errors.New("missing")
	}
	return data, s.types[key], nil
}
func (s *photoTestStore) Delete(_ context.Context, key string) error {
	delete(s.objects, key)
	delete(s.types, key)
	return nil
}

func testPhotoPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	img.Set(0, 0, color.RGBA{R: 255, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestProfilePhotoLifecycle(t *testing.T) {
	ctx := context.Background()
	repo := &photoTestRepo{}
	storage := &photoTestStore{objects: map[string][]byte{}, types: map[string]string{}}
	svc := NewUsers(repo, storage)
	data := testPhotoPNG(t)
	version, err := svc.SavePhoto(ctx, "user", data)
	if err != nil || version != 1 {
		t.Fatalf("save: %d, %v", version, err)
	}
	firstKey := repo.key
	got, contentType, err := svc.Photo(ctx, "user")
	if err != nil || contentType != "image/png" || !bytes.Equal(got, data) {
		t.Fatalf("read: %s, %v", contentType, err)
	}
	version, err = svc.SavePhoto(ctx, "user", data)
	if err != nil || version != 2 || repo.key == firstKey {
		t.Fatalf("replace: %d, %v", version, err)
	}
	if _, ok := storage.objects[firstKey]; ok {
		t.Fatal("previous photo was not removed")
	}
	if err = svc.RemovePhoto(ctx, "user"); err != nil {
		t.Fatal(err)
	}
	if _, _, err = svc.Photo(ctx, "user"); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("removed photo: %v", err)
	}
	if len(storage.objects) != 0 {
		t.Fatal("removed photo remains in storage")
	}
}

func TestProfilePhotoInvalidAndUnavailable(t *testing.T) {
	ctx := context.Background()
	repo := &photoTestRepo{}
	storage := &photoTestStore{objects: map[string][]byte{}, types: map[string]string{}}
	svc := NewUsers(repo, storage)
	for _, data := range [][]byte{nil, []byte("not an image"), make([]byte, MaxPhotoBytes+1)} {
		if _, err := svc.SavePhoto(ctx, "user", data); !errors.Is(err, domain.ErrInvalid) {
			t.Fatalf("invalid photo: %v", err)
		}
	}
	storage.fail = true
	if _, err := svc.SavePhoto(ctx, "user", testPhotoPNG(t)); !errors.Is(err, ErrPhotoUnavailable) || repo.key != "" {
		t.Fatalf("failed upload: %v", err)
	}
	if _, err := NewUsers(repo).SavePhoto(ctx, "user", testPhotoPNG(t)); !errors.Is(err, ErrPhotoUnavailable) {
		t.Fatalf("disabled storage: %v", err)
	}
}
