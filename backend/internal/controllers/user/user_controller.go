package user

import (
	"errors"
	"io"
	"net/http"

	"expensetracker/internal/domain"
	"expensetracker/internal/httpx"
	service "expensetracker/internal/services/user"
)

type Controller struct {
	service   *service.UserService
	responses *httpx.Responder
}

func New(svc *service.UserService, responses *httpx.Responder) *Controller {
	return &Controller{service: svc, responses: responses}
}

func (h *Controller) Me(w http.ResponseWriter, r *http.Request) {
	u, allowed, err := h.service.Profile(r.Context(), httpx.Actor(r).UserID)
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"user":         u,
		"capabilities": map[string]bool{"automatic_capture": allowed, "profile_photos": h.service.PhotosAvailable()},
	})
}

func (h *Controller) GetPhoto(w http.ResponseWriter, r *http.Request) {
	data, contentType, err := h.service.Photo(r.Context(), httpx.Actor(r).UserID)
	if h.photoError(w, r, err) {
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (h *Controller) PutPhoto(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, service.MaxPhotoBytes)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httpx.Error(w, 413, "photo_too_large", "Profile photos must be 2 MB or smaller.")
		} else {
			httpx.Error(w, 422, "invalid_photo", "Could not read the profile photo.")
		}
		return
	}
	version, err := h.service.SavePhoto(r.Context(), httpx.Actor(r).UserID, data)
	if h.photoError(w, r, err) {
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]int64{"photo_version": version})
}

func (h *Controller) DeletePhoto(w http.ResponseWriter, r *http.Request) {
	err := h.service.RemovePhoto(r.Context(), httpx.Actor(r).UserID)
	if h.photoError(w, r, err) {
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]int64{"photo_version": 0})
}

func (h *Controller) photoError(w http.ResponseWriter, r *http.Request, err error) bool {
	if err == nil {
		return false
	}
	switch {
	case errors.Is(err, service.ErrPhotoUnavailable):
		httpx.Error(w, http.StatusServiceUnavailable, "photo_unavailable", "Profile photo storage is unavailable.")
	case errors.Is(err, domain.ErrInvalid):
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_photo", "Choose a JPEG or PNG profile photo up to 2 MB.")
	default:
		h.responses.Fail(w, r, err)
	}
	return true
}

func (h *Controller) SetDisplayName(w http.ResponseWriter, r *http.Request) {
	var input struct {
		DisplayName string `json:"display_name"`
	}
	if !httpx.Decode(w, r, &input) {
		return
	}

	u, err := h.service.SetDisplayName(r.Context(), httpx.Actor(r).UserID, input.DisplayName)
	if errors.Is(err, domain.ErrInvalid) {
		httpx.Error(w, http.StatusUnprocessableEntity, "invalid_display_name", "Enter a display name between 1 and 80 characters without line breaks or control characters.")
		return
	}
	if err != nil {
		h.responses.Fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, u)
}
