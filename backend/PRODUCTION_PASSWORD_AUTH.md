# Hosted email and password authentication

Set `APP_ENV=production` and `AUTH_MODE=password` to enable the existing account registration and sign-in endpoints without an external identity provider. Set `SESSION_SIGNING_KEY` to a persistent base64-encoded random key containing at least 32 bytes. Generate it securely and keep it separate from `CAPTURE_ENCRYPTION_KEY`. Rotating it invalidates active sessions. Do not set `DEV_ACCESS_TOKEN` in production.

Set `CORS_ORIGINS` to the exact HTTPS origin of the hosted frontend. Password authentication rejects POST requests without an allowed Origin. Host the frontend and API behind the same HTTPS origin, with `/api/` reverse-proxied to the Go service; the current frontend sends session cookies using `same-origin` and the cookie has SameSite=Strict. Direct requests from a separate frontend origin cannot restore a browser session in this configuration.

Production PostgreSQL connections must use a verified TLS connection, including migrations. Run migrations before starting the service. New accounts use the existing seven-day refresh session and ten-minute access token. Production capture access still requires the existing administrative entitlement grant.
