package job

import (
	"bytes"
	"context"
	"errors"
	"expensetracker/internal/repositories/shared"
	"github.com/jackc/pgx/v5/pgxpool"
	"time"

	"expensetracker/internal/domain"
	"github.com/jackc/pgx/v5"
)

type Repository struct{ Pool *pgxpool.Pool }

func (s *Repository) EnqueueJob(ctx context.Context, job domain.Job) (string, error) {
	if !domain.ValidID(job.UserID) || !domain.ValidID(job.DedupeKey) || job.Kind == "" ||
		len(job.Kind) > 100 || len(job.RequestHash) != 32 || len(job.Payload) == 0 || len(job.Payload) > 32<<10 {
		return "", domain.ErrInvalid
	}
	if job.MaxAttempts == 0 {
		job.MaxAttempts = 5
	}
	if job.MaxAttempts < 1 || job.MaxAttempts > 10 {
		return "", domain.ErrInvalid
	}
	if job.RunAfter.IsZero() {
		job.RunAfter = time.Now().UTC()
	}
	id := domain.NewID()
	err := s.Pool.QueryRow(ctx, `INSERT INTO background_jobs
        (id,user_id,kind,dedupe_key,request_hash,encrypted_payload,run_after,max_attempts)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(user_id,kind,dedupe_key) DO NOTHING RETURNING id::text`,
		id, job.UserID, job.Kind, job.DedupeKey, job.RequestHash, job.Payload, job.RunAfter, job.MaxAttempts).Scan(&id)
	if !errors.Is(err, pgx.ErrNoRows) {
		return id, shared.Translate(err)
	}
	var existingHash []byte
	err = s.Pool.QueryRow(ctx, `SELECT id::text,request_hash FROM background_jobs WHERE user_id=$1 AND kind=$2 AND dedupe_key=$3`,
		job.UserID, job.Kind, job.DedupeKey).Scan(&id, &existingHash)
	if err != nil {
		return "", shared.Translate(err)
	}
	if !bytes.Equal(existingHash, job.RequestHash) {
		return "", domain.ErrConflict
	}
	return id, nil
}

func (s *Repository) ClaimJob(ctx context.Context, kinds []string, lease time.Duration) (domain.Job, error) {
	var job domain.Job
	if len(kinds) == 0 || lease <= 0 {
		return job, domain.ErrInvalid
	}
	_, err := s.Pool.Exec(ctx, `UPDATE background_jobs SET status='failed',last_error_code='attempts_exhausted',lease_token=NULL,lease_expires_at=NULL
        WHERE kind=ANY($1::text[]) AND status='running' AND lease_expires_at<now() AND attempts>=max_attempts`, kinds)
	if err != nil {
		return job, err
	}
	leaseToken := domain.NewID()
	err = s.Pool.QueryRow(ctx, `WITH candidate AS (
        SELECT id FROM background_jobs WHERE kind=ANY($1::text[]) AND attempts<max_attempts
          AND ((status='queued' AND run_after<=now()) OR (status='running' AND lease_expires_at<now()))
        ORDER BY run_after,created_at LIMIT 1 FOR UPDATE SKIP LOCKED
    ) UPDATE background_jobs j SET status='running',attempts=j.attempts+1,lease_token=$2,
        lease_expires_at=now()+make_interval(secs => $3::double precision)
      FROM candidate WHERE j.id=candidate.id
      RETURNING j.id::text,j.user_id::text,j.kind,j.dedupe_key::text,j.request_hash,j.encrypted_payload,j.run_after,j.attempts,j.max_attempts,j.lease_token::text`,
		kinds, leaseToken, lease.Seconds()).Scan(&job.ID, &job.UserID, &job.Kind, &job.DedupeKey, &job.RequestHash, &job.Payload, &job.RunAfter, &job.Attempts, &job.MaxAttempts, &job.LeaseToken)
	return job, shared.Translate(err)
}

func (s *Repository) CompleteJob(ctx context.Context, job domain.Job) error {
	tag, err := s.Pool.Exec(ctx, `UPDATE background_jobs SET status='completed',completed_at=now(),lease_token=NULL,lease_expires_at=NULL,last_error_code=NULL
        WHERE id=$1 AND lease_token=$2 AND status='running' AND lease_expires_at>now()`, job.ID, job.LeaseToken)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrConflict
	}
	return nil
}

func (s *Repository) RetryJob(ctx context.Context, job domain.Job, delay time.Duration) error {
	tag, err := s.Pool.Exec(ctx, `UPDATE background_jobs SET
        status=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'queued' END,
        run_after=now()+make_interval(secs => $3::double precision),lease_token=NULL,lease_expires_at=NULL,last_error_code='handler_failed'
        WHERE id=$1 AND lease_token=$2 AND status='running' AND lease_expires_at>now()`, job.ID, job.LeaseToken, delay.Seconds())
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrConflict
	}
	return nil
}
