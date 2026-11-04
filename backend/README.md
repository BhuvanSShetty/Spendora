# Expense Tracker backend

Go HTTP API and PostgreSQL persistence for Spendora. This module now lives in
`backend/`; run the commands below from that directory. The React application lives
in `../frontend/` and uses the same financial records as Android and Apple Shortcuts.

**Status:** source and configuration files only. Per the current instruction, no
application, formatter, dependency resolver, build, migration, Docker container, or
test has been run. The code and image/dependency versions still need execution-based
verification. This is a starting implementation, not a verified production release.

## Structure

```text
cmd/
  api/main.go                        HTTP process startup
  migrate/main.go                    Database migrations
  admin/main.go                      Operator-only beta access
  worker/main.go                     Optional background worker
internal/
  api/                               Server composition, authentication, middleware
  routes/
    routes.go                        Combines feature route registrations
    user/user_routes.go
    transaction/transaction_routes.go
    capture/capture_routes.go
    ...                              Other feature route packages
  controllers/
    user/user_controller.go
    transaction/transaction_controller.go
    capture/capture_controller.go
    ...                              Other feature controller packages
  services/
    user/user_service.go
    transaction/transaction_service.go
    capture/capture_service.go
    ...                              Business rules and repository interfaces
  models/
    user/user_model.go
    transaction/transaction_model.go
    capture/capture_model.go
    ...                              Concrete feature model definitions
  repositories/
    repositories.go                  Assembles PostgreSQL feature repositories
    user/user_repository.go
    transaction/transaction_repository.go
    capture/capture_repository.go
    job/job_repository.go
    shared/helpers.go                Atomic retry receipts and SQL error mapping
    ...                              Other feature SQL packages
  jobs/
    worker.go                        Shared execution, leases, retry dispatch
    capture/capture_jobs.go                 Optional asynchronous capture adapter
  httpx/                             Shared HTTP context, JSON, errors, validation
  core/                              Shared IDs, money, errors, dates
  domain/                            Domain aliases for feature models and core errors
  parser/                            Conservative bank-message parsing
  secure/                            Credential hashing and payload encryption
  database/migrations/               Embedded ordered migrations
  config/                            Environment and secret-file configuration
docs/
  api.md
  architecture.md
  openapi.yaml
```

Go uses structs, methods, and interfaces rather than classes. `api.Server`,
`services/capture.CaptureService`, `services/transaction.TransactionService`, and `repositories.Store` are
instantiated types. Dependencies are wired explicitly in the entry point/server
constructor. There is no global service locator or framework inheritance.

## Implemented source

- Authenticated profile and capture-capability checks.
- Local-only development bearer authentication and production RS256 verification.
- User-owned categories and financial accounts.
- Manual transaction creation, listing, reading, full replacement, and soft deletion.
- Optimistic version checking and cursor-based transaction pagination.
- Restricted, hashed, expiring, revocable Apple Shortcut credentials.
- Connection testing and encrypted SMS capture with synchronous conservative parsing.
- Atomic capture/transaction creation and idempotency receipts, including concurrent retries.
- Versioned category budgets and monthly dashboard/category totals.
- PostgreSQL migrations with checksums and a migration lock.
- Docker configurations for local development, production packaging, and isolated tests.
- An optional PostgreSQL-backed worker, encrypted capture jobs, leases, retries, and attempt limits.
- Unit/service/security tests and real-PostgreSQL integration test cases.

## Explicitly not implemented yet

- User-facing login/signup redirects, refresh flows, or identity-provider provisioning UI.
- Automatic JWKS key discovery/rotation; the initial verifier uses one configured RSA key.
- Live payment-provider adapters, signed billing webhooks, and store purchase verification.
- A native Android/iOS app or signed/distributable Apple Shortcut artifact.
- Universal bank-format support, merchant suggestion rules, or cross-source duplicate matching.
- Capture correction/resolution UI/API; `needs_input` captures are retained for later support.
- Statement/Excel imports, server-side exports, incremental device sync, or scheduled reminders.
- Account deletion/export workflows, source-message retention jobs, and operational alerting.

These are follow-up milestones. Capture access currently uses local development
grants or explicit operator-issued closed-beta grants. No endpoint accepts a client
claim that a payment succeeded. Do not open paid public registration until billing,
account/data lifecycle features, and the relevant platform approvals are completed.

## Local Docker setup (commands for when execution is authorised)

Docker Compose provides PostgreSQL, a one-shot migration container, and the API.
Both published ports bind to loopback. A development user with a local capture
entitlement is created on startup only when `APP_ENV=local`.

```sh
cp .env.example .env
docker compose up --build -d
docker compose logs -f api
```

The API address is `http://localhost:8080`. Use the `DEV_ACCESS_TOKEN` from `.env`
as a bearer credential. The provided local encryption key/password/token are
development examples only. Use URI-safe alphanumeric PostgreSQL credentials in the
local Compose variables, or supply a correctly escaped connection URL when running
outside Compose.

```sh
curl http://localhost:8080/health/ready
curl -H 'Authorization: Bearer local-development-token-change-before-sharing' http://localhost:8080/v1/me
```

`docker compose down` stops services and preserves the database volume. Do not remove
the volume unless you intentionally want to delete local records.

## Production Docker configuration

For provider-specific instructions, see [AWS](../docs/hosting-aws.md),
[Render](../docs/hosting-render.md), and the
[shared production configuration](../docs/README.md).

The final image is a non-root, shell-free runtime with compiled API/migration/admin
binaries. The production composition uses an external PostgreSQL server with verified
TLS and distinct runtime/migration connection secrets. It does not create or expose
a production PostgreSQL container.

Before starting it:

1. Build and publish a release image; set `API_IMAGE` to that tag or immutable digest.
2. Copy `.env.production.example` to `.env.production` and set your actual origins,
   identity-provider issuer, and **API resource audience** (not the OAuth client ID).
3. Create the secret files referenced there. `database_url` and
   `migration_database_url` each contain one PostgreSQL URL using `sslmode=verify-full`.
   The latter uses a migration-capable role. Give the API role only required DML
   privileges after the schema is created, not schema ownership/DDL privileges.
4. Put a fresh base64-encoded 32-byte key in `capture_key`. Preserve it in a secret
   manager; losing it makes existing source-message ciphertext unreadable.
5. Put the identity provider's RSA public key (PEM, at least 2048 bits) in
   `jwt_public_key.pem`. Use a provider that issues RS256 JWT access tokens for this API.
6. Supply HTTPS termination through your reverse proxy/load balancer. The container
   speaks HTTP internally; its default published address is loopback.

```sh
docker build --target production -t expense-tracker-api:release .
docker compose --env-file .env.production -f compose.production.yaml up -d
```

Migrations run before the API starts and fail if an already-applied migration was
modified. Add a new migration rather than editing an applied one. Run the migration
command as a release step instead of a Compose dependency in an orchestrated deployment.

JWT issuer/audience/expiry/signature are verified; development authentication is
forbidden in production. RSA public-key rotation currently requires a configuration
update/restart. Implement JWKS caching/rotation before using a frequently rotating provider.
The API currently uses bearer authentication; a future browser cookie session layer
must add CSRF protection rather than reusing the local development token in a website.

## Tests (written, not executed)

Unit tests cover money precision, malformed messages, AES-GCM tampering/owner binding,
JWT claim/algorithm rejection, request boundaries, service access checks, rate limits,
and background-job acknowledgements/retries/encrypted owner binding.

```sh
make unit
```

Integration tests use a real isolated PostgreSQL database in temporary container
storage. They test migrations, concurrent retries, tenant isolation, credential
revocation/scope, optimistic updates/deletion, pagination, subscription expiry, budgets,
and spending totals that exclude transfers/income/excluded records and subtract refunds.
Job tests also cover enqueue deduplication, stale lease rejection, lease recovery, and
terminal failure after the attempt limit.

```sh
make integration
docker compose -f compose.test.yaml down
```

With Go and a dedicated PostgreSQL test database available, equivalent commands are:

```sh
go mod tidy
gofmt -w cmd internal
go vet ./...
go test -race ./...
# Set TEST_DATABASE_URL to a dedicated database whose name ends in _test.
go test -race -tags=integration ./...
```

`go.sum` has deliberately not been fabricated: dependency resolution was not run.
Generate and review it with the first authorised `go mod tidy`, then commit it.
Docker dependency resolution also happens only when you choose to build.

## Operator-only beta access

`cmd/admin` can grant/revoke capture access for an existing user. It requires direct
database credentials with the necessary subscription-write permissions and should
only be available to operators. It is not a payment integration.

```sh
go run ./cmd/admin -user USER_UUID -days 30
go run ./cmd/admin -user USER_UUID -revoke
```

## Background jobs

Existing features have separate route, controller, service, model, and repository
folders, with feature subfolders in each layer: for example `routes/user`,
`controllers/user`, `services/user`, `models/user`, and `repositories/user`.
Asynchronous feature adapters live in `internal/jobs/<feature>/<feature>_jobs.go` and reuse
the same services as HTTP controllers. The first adapter is `jobs/capture/capture_jobs.go`;
reminder, import, billing, and deletion adapters get their own feature folders when
implemented. There are no empty success-only handlers.

The normal capture HTTP endpoint still processes synchronously. Internal callers can
explicitly use `CaptureJobs.Enqueue` to save an encrypted `captures.submit` job. There
is no public asynchronous enqueue endpoint yet. The optional worker handles only its
registered job types; it can remain idle until an internal producer is connected.

Commands for later use, not executed here:

```sh
docker compose --profile workers up --build -d
docker compose --env-file .env.production -f compose.production.yaml --profile workers up -d
```

The queue uses database leases and `FOR UPDATE SKIP LOCKED`; workers can run as separate
processes. Handlers have a 30-second context deadline and a 60-second lease. Failed jobs
retry with backoff up to five claims by default. An expired/stale worker cannot acknowledge
another worker's lease. Capture processing is idempotent, so recovery after a process
crash cannot create another transaction for the same event. Payloads are encrypted and
bound to the authenticated owner. Retention and operator retry tooling remain follow-up work.

## Operational limits of this first version

- Rate limits are per process; use a shared implementation before horizontal scaling.
- Retry receipts are retained indefinitely for now. Design safe retention before pruning.
- Captures are parsed synchronously. The receipt is returned only after DB commit.
- A stable event UUID prevents retry duplicates, not separate alerts for the same payment.
- The source-message timestamp is used as an initial date in the user's timezone;
  it is not guaranteed to be the bank's posting date.
- Parser output always needs review; the parser is not a substitute for bank reconciliation.
- Backups, source-data retention, recovery drills, billing, data deletion, and external
  authentication setup must be completed before a public production launch.
