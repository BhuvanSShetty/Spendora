package capture

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"strings"

	"expensetracker/internal/domain"
	"expensetracker/internal/secure"
)

const CaptureSubmit = "captures.submit"

type CaptureApplication interface {
	RequireAccess(context.Context, string) error
	Submit(context.Context, string, string, domain.CaptureInput) (domain.Capture, bool, error)
}

type Enqueuer interface {
	EnqueueJob(context.Context, domain.Job) (string, error)
}
type PayloadCipher interface {
	Encrypt([]byte, string) ([]byte, error)
	Decrypt([]byte, string) ([]byte, error)
}

// CaptureJobs is an optional async adapter. The existing HTTP capture endpoint
// remains synchronous; future callers can explicitly enqueue using this adapter.
type CaptureJobs struct {
	application CaptureApplication
	queue       Enqueuer
	cipher      PayloadCipher
}

func NewCaptureJobs(application CaptureApplication, queue Enqueuer, cipher PayloadCipher) *CaptureJobs {
	return &CaptureJobs{application: application, queue: queue, cipher: cipher}
}

type capturePayload struct {
	CredentialID string              `json:"credential_id"`
	Input        domain.CaptureInput `json:"input"`
}

func (j *CaptureJobs) Enqueue(ctx context.Context, userID, credentialID string, input domain.CaptureInput) (string, error) {
	if !domain.ValidID(userID) || (credentialID != "" && !domain.ValidID(credentialID)) {
		return "", domain.ErrInvalid
	}
	input.ClientEventID = strings.ToLower(input.ClientEventID)
	if err := input.Validate(); err != nil {
		return "", domain.ErrInvalid
	}
	if err := j.application.RequireAccess(ctx, userID); err != nil {
		return "", err
	}
	plain, err := json.Marshal(capturePayload{CredentialID: credentialID, Input: input})
	if err != nil {
		return "", err
	}
	encrypted, err := j.cipher.Encrypt(plain, userID)
	if err != nil {
		return "", err
	}
	return j.queue.EnqueueJob(ctx, domain.Job{
		UserID: userID, Kind: CaptureSubmit, DedupeKey: input.ClientEventID,
		RequestHash: secure.Hash(string(plain)), Payload: encrypted, MaxAttempts: 5,
	})
}

func (j *CaptureJobs) Handle(ctx context.Context, job domain.Job) error {
	if job.Kind != CaptureSubmit {
		return domain.ErrInvalid
	}
	plain, err := j.cipher.Decrypt(job.Payload, job.UserID)
	if err != nil {
		return err
	}
	var payload capturePayload
	decoder := json.NewDecoder(bytes.NewReader(plain))
	decoder.DisallowUnknownFields()
	if err = decoder.Decode(&payload); err != nil {
		return err
	}
	if err = decoder.Decode(new(any)); err != io.EOF {
		return domain.ErrInvalid
	}
	if payload.Input.ClientEventID != job.DedupeKey {
		return domain.ErrInvalid
	}
	_, _, err = j.application.Submit(ctx, job.UserID, payload.CredentialID, payload.Input)
	return err
}
