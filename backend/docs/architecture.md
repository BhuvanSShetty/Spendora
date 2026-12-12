# Go application structure

## Feature folders within separate layers

```text
internal/
  routes/
    routes.go
    user/user_routes.go
    category/category_routes.go
    account/account_routes.go
    transaction/transaction_routes.go
    capture/capture_routes.go
    capture_credential/capture_credential_routes.go
    budget/budget_routes.go
    dashboard/dashboard_routes.go
  controllers/
    user/user_controller.go
    category/category_controller.go
    account/account_controller.go
    transaction/transaction_controller.go
    capture/capture_controller.go
    capture_credential/capture_credential_controller.go
    budget/budget_controller.go
    dashboard/dashboard_controller.go
  services/
    user/user_service.go
    category/category_service.go
    account/account_service.go
    transaction/transaction_service.go
    capture/capture_service.go
    capture_credential/capture_credential_service.go
    budget/budget_service.go
    dashboard/dashboard_service.go
  models/
    <feature>/<feature>_model.go
    transaction/transaction_query.go
  repositories/
    repositories.go
    <feature>/<feature>_repository.go
    shared/helpers.go
  jobs/
    worker.go
    capture/capture_jobs.go
  httpx/
    context.go
    json.go
    errors.go
    request.go
  core/
    common.go
    dates.go
  domain/
    common.go
    models.go
```

Each folder is a distinct Go package. Routes and controllers have their own
packages and public constructors/methods. Feature names appear in both the folder
and filename: `controllers/user/user_controller.go` and `routes/user/user_routes.go`.
Services, models, repositories, and feature jobs use the same naming convention.

## Mapping from Node.js

| Familiar Node layer | Go implementation |
| --- | --- |
| `index.js` | `cmd/api/main.go` and server composition in `internal/api` |
| Main routes file | `internal/routes/routes.go` |
| User routes | `internal/routes/user/user_routes.go` |
| User controller | `internal/controllers/user/user_controller.go` |
| User service | `internal/services/user/user_service.go` |
| User model | `internal/models/user/user_model.go` |
| User repository | `internal/repositories/user/user_repository.go` |
| Feature background jobs | `internal/jobs/<feature>/<feature>_jobs.go` |
| Shared background execution | `internal/jobs/worker.go`, started by `cmd/worker` |
| HTTP helpers | `internal/httpx` |

Go uses structs, methods, interfaces, and composition. Each feature controller is a
`Controller` struct with its own service dependency. Services define the repository
interfaces they consume; repositories implement those interfaces through their method
sets. Dependencies are injected using constructors rather than global service instances.

## Request flow

```text
cmd/api -> api.Server
  -> authenticate / HTTP middleware
  -> routes/user.Register
  -> controllers/user.Controller
  -> services/user.UserService
  -> repositories/user.Repository
  -> PostgreSQL
```

The main route package assembles feature registrations; it does not contain business
logic. Controllers bind requests and format responses. Services apply application
rules. Repositories own SQL, row ownership, database transactions, and constraints.

`api.New` is the composition point for services, controllers, and routes.
`repositories.New` assembles the concrete PostgreSQL repositories. Authentication
and readiness are infrastructure concerns and use their repository/connection
dependencies directly.

Shared HTTP helpers do not import controllers or routes, preventing dependency cycles.
Concrete model definitions live under `models/<feature>`. The small `domain` package
exposes aliases to those same types, plus shared core errors, so application interfaces
can refer to domain types without duplicating model definitions.

## Background flow

```text
cmd/worker
  -> jobs.Worker claims a registered job type
  -> jobs/capture.CaptureJobs
  -> services/capture.CaptureService
  -> repositories/capture.Repository
  -> PostgreSQL
```

The optional worker is a separate process. Feature job handlers reuse services, never
HTTP controllers. The concrete queue lives in `repositories/job/job_repository.go`.

Queue delivery is at least once. Claims use leases and `FOR UPDATE SKIP LOCKED`.
A stale worker cannot acknowledge another worker's lease. Failed jobs retry with
backoff up to their attempt limit. Job payloads are encrypted and bound to their owner.
Handlers must be idempotent; the capture handler preserves the capture event UUID.

The existing capture HTTP endpoint remains synchronous. Internal callers can explicitly
enqueue using the optional capture job adapter. A public async enqueue endpoint has
not been added. Reminders, imports, billing reconciliation, and user deletion each get
their own job folder as those operations are implemented.

## Capture consistency

The service checks access, validates the capture, calculates the initial local date,
parses conservatively, and encrypts the source payload. The capture repository writes
the event, optional transaction, and retry receipt atomically. It calls the transaction
repository's transaction-scoped insert function to reuse financial reference validation.
Concurrent retries serialize on the same user/event key. An accepted result follows commit.

Unsupported messages remain `needs_input`; OTP and failed-payment messages are
`ignored`. Those messages do not become expenses their capture status, reason, and
idempotency receipt remain stored, but their encrypted source payload is omitted.
A later capture-resolution feature will support correction and explicit linking of
separate alerts for one transaction.

## Tenant ownership

All user-owned queries filter by authenticated user ID. Composite foreign keys prevent
a transaction from referencing another user's account/category. Shortcut credentials
are owner-bound, capture-only, expiring, and revocable. The shared HTTP principal is
populated by authentication before feature controllers execute.

## Verification status

This folder reorganisation changes source files and wiring only. No application,
formatter, dependency resolver, build, Docker container, migration, or test has been run.
Existing tests were relocated or had imports updated to follow the new package layout.

## Follow-up features

- Signed payment-provider events and subscription reconciliation.
- Login/signup integration and JWKS key rotation.
- Import, reminder, and deletion job handlers.
- Commit-safe incremental device sync.
- Capture correction, merchant rules, and explicit duplicate linking.
- Data export/deletion and encrypted-source retention policies.

Add actual implementations before registering routes or handlers for these features.
