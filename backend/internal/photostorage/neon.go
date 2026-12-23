// Package photostorage stores profile images in a Neon S3-compatible bucket.
package photostorage

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/url"
	"os"
	"strings"
	"time"

	users "expensetracker/internal/services/user"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

type Store struct {
	client *s3.Client
	bucket string
	logger *slog.Logger
}

// FromEnvironment leaves photo storage disabled when it has not been configured.
func FromEnvironment(ctx context.Context, logger *slog.Logger) (users.PhotoStorage, error) {
	bucket, endpoint, region := photoSettings(os.Getenv)
	if bucket == "" && endpoint == "" && region == "" {
		return nil, nil
	}
	if bucket == "" || endpoint == "" || region == "" {
		return nil, errors.New("profile photo storage configuration is incomplete")
	}
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(region))
	if err != nil {
		return nil, errors.New("could not initialize profile photo storage")
	}
	client := s3.NewFromConfig(cfg, func(options *s3.Options) {
		options.BaseEndpoint = aws.String(endpoint)
		options.UsePathStyle = true
	})
	return &Store{client: client, bucket: bucket, logger: logger}, nil
}

// Dedicated photo settings take precedence over the standard S3 aliases.
func photoSettings(getenv func(string) string) (bucket, endpoint, region string) {
	value := func(key string) string { return strings.TrimSpace(getenv(key)) }
	bucket = value("NEON_PHOTO_BUCKET")
	endpoint = value("NEON_PHOTO_ENDPOINT")
	region = value("NEON_PHOTO_REGION")
	if bucket == "" && endpoint == "" && region == "" {
		return
	}
	if endpoint == "" {
		endpoint = value("AWS_ENDPOINT_URL_S3")
	}
	if region == "" {
		region = value("AWS_REGION")
	}
	return
}

func (s *Store) Put(ctx context.Context, key string, data []byte, contentType string) error {
	started := time.Now()
	_, err := s.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket: aws.String(s.bucket), Key: aws.String(key), Body: bytes.NewReader(data),
		ContentType: aws.String(contentType),
	})
	if err != nil && s.logger != nil {
		status, _ := storageHTTPStatus(err)
		s.logger.WarnContext(ctx, "profile photo storage upload failed",
			"storage_http_status", status, "failure_kind", storageFailureKind(err, status),
			"error_types", storageErrorTypes(err), "elapsed_ms", time.Since(started).Milliseconds(),
			"sdk_operations", storageOperations(err),
			"request_deadline_reached", errors.Is(ctx.Err(), context.DeadlineExceeded))
	}
	return err
}

// Report error categories and types only, without request URLs or error messages.
func storageFailureKind(err error, status int) string {
	if status != 0 {
		return "http_response"
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return "timeout"
	}
	if errors.Is(err, context.Canceled) {
		return "canceled"
	}
	var dns *net.DNSError
	if errors.As(err, &dns) {
		return "dns"
	}
	var op *net.OpError
	if errors.As(err, &op) {
		return "network"
	}
	var request *url.Error
	if errors.As(err, &request) {
		return "http_client"
	}
	return "client_error"
}

func storageErrorTypes(err error) []string {
	var types []string
	for err != nil && len(types) < 10 {
		types = append(types, fmt.Sprintf("%T", err))
		err = errors.Unwrap(err)
	}
	return types
}

// Operation names identify nested SDK calls without including request data.
func storageOperations(err error) []string {
	var operations []string
	for depth := 0; err != nil && depth < 20; depth++ {
		if op, ok := err.(interface {
			Service() string
			Operation() string
		}); ok {
			operations = append(operations, op.Service()+"."+op.Operation())
		}
		err = errors.Unwrap(err)
	}
	return operations
}

// storageHTTPStatus extracts the response status without logging request details.
func storageHTTPStatus(err error) (int, bool) {
	var response interface{ HTTPStatusCode() int }
	if errors.As(err, &response) {
		return response.HTTPStatusCode(), true
	}
	return 0, false
}

func (s *Store) Get(ctx context.Context, key string) ([]byte, string, error) {
	object, err := s.client.GetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)})
	if err != nil {
		return nil, "", err
	}
	defer object.Body.Close()
	data, err := io.ReadAll(io.LimitReader(object.Body, users.MaxPhotoBytes+1))
	if err != nil {
		return nil, "", err
	}
	if len(data) > users.MaxPhotoBytes {
		return nil, "", errors.New("profile photo exceeds size limit")
	}
	return data, aws.ToString(object.ContentType), nil
}

func (s *Store) Delete(ctx context.Context, key string) error {
	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)})
	return err
}
