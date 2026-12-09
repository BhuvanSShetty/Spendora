# Spendora setup guides

Written against the current repository on 5 December 2026. Commands and provider
examples are instructions for a later deployment; no cloud resources were created,
Shortcuts published, dependencies installed, or application tests run while writing
these guides. Provider settings and plans can change; official references are linked
beside the relevant instructions.

## Choose a guide

| Goal | Guide |
| --- | --- |
| Understand immediate review, Add later, and evening email reminders | [Capture and review flow](capture-review-reminders.md) |
| Follow every iPhone action and field during manual setup | [Shortcuts setup README](../shortcuts/README.md) |
| Send iPhone transaction messages to Spendora | [iOS Shortcuts](ios-shortcuts.md) |
| Host the API, PostgreSQL, and optionally the React UI on Render | [Render](hosting-render.md) |
| Host the React UI on Vercel and connect a separately hosted API | [Vercel](hosting-vercel.md) |
| Host the API and database on AWS, with the UI on AWS or Vercel | [AWS](hosting-aws.md) |

For the first hosted beta, I suggest Vercel for the React UI and Render for the API
and database. You can also keep the UI on Render. The AWS guide provides an ECS
Fargate/RDS deployment when you want more infrastructure control. These are
deployment recommendations, not price estimates; check each provider's current
pricing before creating resources.

## Understand the addresses

The Go server exposes `/v1/...`. `/api` is a prefix added by our local frontend proxy
and Docker Nginx configuration; the Go server itself does not expose `/api/v1/...`.

| Connection | Frontend API base | Shortcut capture endpoint |
| --- | --- | --- |
| Local Vite or full-stack Docker | `/api` | `http://localhost:3000/api/v1/captures` on the computer only |
| Public API called directly | `https://api.example.com` | `https://api.example.com/v1/captures` |
| Public website with an explicit API proxy | `/api` | `https://app.example.com/api/v1/captures` |

`example.com`, `YOUR_*`, ARNs, account IDs, and resource names in these guides are
placeholders. No public Spendora URL or shared iCloud Shortcut is configured yet.
An iPhone cannot reach the computer's API by using `localhost` on the phone.

## Before the first deployment

From the repository root, when execution is authorised:

```sh
npm --prefix frontend install
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
```

From `backend/`, resolve Go dependencies and validate the module:

```sh
go mod tidy
go vet ./...
go test -race ./...
```

Use the integration test instructions in [the backend README](../backend/README.md)
with an isolated test database. Review and commit the generated `go.sum` and
`frontend/package-lock.json` before enabling automatic production deployment. Once
the npm lockfile is committed, use `npm ci` for hosted frontend builds.

The backend currently requires Go 1.27+ according to `backend/go.mod`. The frontend
requires Node.js 22.12+; select a supported LTS major and keep its patch releases
updated. Resolve any build or test failures before following a hosting guide.

## Shared production configuration

The API needs these settings. Configure them on the API host, never in the frontend.

| Setting | Value / requirement |
| --- | --- |
| `APP_ENV` | `production` |
| `LISTEN_ADDR` | `:8080`, or another port matched by the host/load balancer |
| `DATABASE_URL` or `DATABASE_URL_FILE` | Runtime PostgreSQL URL using `sslmode=verify-full` |
| `CAPTURE_ENCRYPTION_KEY` or `CAPTURE_ENCRYPTION_KEY_FILE` | A new base64-encoded 32-byte key; preserve it across deployments |
| `JWT_ISSUER` | Exact HTTPS issuer of the identity provider |
| `JWT_AUDIENCE` | API resource audience present in the access token's `aud` claim |
| `JWT_PUBLIC_KEY_FILE` | Readable file containing the provider's RSA public key in PEM format, at least 2048 bits |
| `CORS_ORIGINS` | Comma-separated exact HTTPS website origins, without trailing slashes |

For the settings supporting `_FILE`, set either the value or the file path, not
both. `JWT_PUBLIC_KEY_FILE` specifically requires a file; `JWT_PUBLIC_KEY` is not a
supported alternative. Do not set `DEV_ACCESS_TOKEN` or `DEV_ACCESS_TOKEN_FILE` in
production: the application rejects them.

Generate the encryption key locally when ready, then store the result in your
provider's secret manager:

```sh
openssl rand -base64 32
```

This produces a real secret. Do not commit it, paste it into public build logs, or
regenerate it on every deploy. Changing it without a migration makes existing
encrypted capture payloads unreadable.

The only frontend configuration needed for a direct API connection is:

```dotenv
VITE_API_BASE_URL=https://api.example.com
```

Do not append `/v1` or `/api` to that direct Go API base. The frontend adds `/v1/...`.
All `VITE_` values are public and baked into the build. Never put credentials in
them. A changed API base requires a new frontend build.

## Authentication and capture access

The existing production API verifies RS256 JWT access tokens, including issuer,
audience, and expiry. Arrange an identity provider that issues a compatible API
access token and export its RSA public key as PEM. An ID token or a token for a
different audience is not a substitute. The verifier uses one configured key; JWKS
discovery and automatic key rotation are not implemented.

The website currently connects with a full account token held in tab memory.
`VITE_AUTH_LOGIN_URL` can add a provider login link, but does not implement an OAuth
callback, token exchange, renewal, or signup. Deploying the site does not complete
those integrations. Use the current token workflow for a controlled beta.

Capture requires an active entitlement as well as a valid capture key. Production
does not create local development grants. To test capture:

1. Call `GET /v1/me` with a valid account token. This provisions/returns the user.
2. An operator grants that existing user's capture access using the admin binary:
   `admin -user USER_UUID -days 30` (the location differs by hosting guide).
3. Refresh the workspace, then create a capture key under Connections.

That grant is a closed-beta mechanism, not a payment integration. Checkout, payment
verification, and purchase-driven entitlement management remain follow-up work.

## Verify a deployed system

Use synthetic messages and expenses for initial checks:

1. `GET https://api.example.com/health/live` returns 200.
2. `GET https://api.example.com/health/ready` returns 200 after migrations.
3. Open the website and connect with a compatible account token.
4. Add categories/accounts, a budget, an expense, and a refund. Reload, reconnect,
   and verify the records and totals persist.
5. Create a restricted capture key and run the connection/capture checks in the
   [Shortcut guide](ios-shortcuts.md#test-before-enabling-automation).
6. Retry the exact same capture once and verify it does not create another expense.
7. Revoke the key and verify subsequent submissions with it are rejected.

Keep migrations as a release step using a migration-capable database role. Give the
running API its own DML role. Keep the encryption key backed up with your recovery
plan. Current per-process rate limiting needs a shared replacement before scaling
to multiple API replicas; the optional worker is not required for synchronous
`POST /v1/captures`.

See [API contracts](../backend/docs/api.md) for request bodies and response statuses.
