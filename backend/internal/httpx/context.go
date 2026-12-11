package httpx

import (
	"context"
	"net/http"
)

type Principal struct {
	UserID       string
	CredentialID string
}
type principalKey struct{}

func WithPrincipal(ctx context.Context, principal Principal) context.Context {
	return context.WithValue(ctx, principalKey{}, principal)
}

func Actor(request *http.Request) Principal {
	return request.Context().Value(principalKey{}).(Principal)
}
