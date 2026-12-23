package user

import (
	"bytes"
	"context"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"time"

	"expensetracker/internal/domain"
)

const MaxPhotoBytes = 2 << 20

var ErrPhotoUnavailable = errors.New("profile photo storage is unavailable")

type PhotoStorage interface {
	Put(context.Context, string, []byte, string) error
	Get(context.Context, string) ([]byte, string, error)
	Delete(context.Context, string) error
}

func (s *UserService) PhotosAvailable() bool { return s.photos != nil }

func (s *UserService) Photo(ctx context.Context, userID string) ([]byte, string, error) {
	if s.photos == nil {
		return nil, "", ErrPhotoUnavailable
	}
	key, err := s.repository.PhotoKey(ctx, userID)
	if err != nil {
		return nil, "", err
	}
	if key == "" {
		return nil, "", domain.ErrNotFound
	}
	data, contentType, err := s.photos.Get(ctx, key)
	if err != nil {
		return nil, "", ErrPhotoUnavailable
	}
	return data, contentType, nil
}

func (s *UserService) SavePhoto(ctx context.Context, userID string, data []byte) (int64, error) {
	if s.photos == nil {
		return 0, ErrPhotoUnavailable
	}
	if len(data) == 0 || len(data) > MaxPhotoBytes {
		return 0, domain.ErrInvalid
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width < 1 || config.Height < 1 {
		return 0, domain.ErrInvalid
	}
	var contentType string
	switch format {
	case "jpeg":
		contentType = "image/jpeg"
	case "png":
		contentType = "image/png"
	default:
		return 0, domain.ErrInvalid
	}
	key := "profiles/" + userID + "/" + domain.NewID()
	if err = s.photos.Put(ctx, key, data, contentType); err != nil {
		return 0, ErrPhotoUnavailable
	}
	previous, version, err := s.repository.SwapPhotoKey(ctx, userID, key)
	if err != nil {
		// A commit may have succeeded even if its response was lost. Keep the
		// uploaded object until the database reference can be reconciled.
		return 0, err
	}
	s.removePreviousPhoto(ctx, previous)
	return version, nil
}

func (s *UserService) RemovePhoto(ctx context.Context, userID string) error {
	if s.photos == nil {
		return ErrPhotoUnavailable
	}
	previous, _, err := s.repository.SwapPhotoKey(ctx, userID, "")
	if err != nil {
		return err
	}
	s.removePreviousPhoto(ctx, previous)
	return nil
}

func (s *UserService) removePreviousPhoto(ctx context.Context, key string) {
	if key == "" {
		return
	}
	cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	_ = s.photos.Delete(cleanup, key)
}
