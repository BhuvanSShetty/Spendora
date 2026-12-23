# Host Spendora on Render

Read [shared deployment requirements](README.md) first. This guide uses a native Go
Web Service, a managed PostgreSQL database, and either a Render Static Site or the
[Vercel frontend](hosting-vercel.md). It does not deploy Docker Compose to Render.

No deployment has been run. Resolve dependencies, commit the lockfiles, and pass the
local checks before creating hosted services.

## 1. Create PostgreSQL

Create **New → Postgres**, choose a region near your users, and keep the API in the
same region. Choose a database plan with the storage, retention, and backup options
you need. [Render Postgres setup](https://render.com/docs/postgresql-creating-connecting).

For this application's production configuration, use the database's **external
hostname** with `sslmode=verify-full`, for both runtime and migration URLs:

```text
postgresql://APP_USER:URL_ENCODED_PASSWORD@EXTERNAL_DB_HOST:5432/DATABASE?sslmode=verify-full
```

Render's internal PostgreSQL connection uses self-signed certificates and does not
support `verify-full`. The current Go backend deliberately rejects unverified TLS.
Using the external hostname preserves that policy; do not switch the app to local
mode or weaken its TLS checks just to use the internal URL.
[Render: connection/TLS differences](https://render.com/docs/postgresql-creating-connecting#internal-connections),
[Render: external certificate verification](https://render.com/tutorials/postgres-on-render/connection-strings).

Keep the provider's complete external hostname, not its resolved IP. Use its access
controls to allow the API service's outbound ranges and any specifically needed
operator/CI addresses. Keep the runtime and migration login credentials separate.
Create the runtime role and grant it table DML/schema usage after migrations; the
API role should not own or modify the schema.

## 2. Create the API Web Service

Connect the GitHub repository and create a **Web Service** with these settings:

| Setting | Value |
| --- | --- |
| Repository | `BhuvanSharefile/Spendora` |
| Branch | Your reviewed release branch, initially `main` |
| Root Directory | `backend` |
| Runtime / Language | Go |
| Build Command | See below |
| Pre-deploy Command | `DATABASE_URL="$MIGRATION_DATABASE_URL" ./bin/migrate` |
| Start Command | `env -u MIGRATION_DATABASE_URL ./bin/api` |
| Health Check Path | `/health/live` |
| Listening address | Set `LISTEN_ADDR=:8080` explicitly |

Build command, on one line in the dashboard:

```sh
go build -trimpath -o bin/api ./cmd/api && go build -trimpath -o bin/migrate ./cmd/migrate && go build -trimpath -o bin/admin ./cmd/admin
```

The root directory makes these paths relative to `backend/`.
[Render: monorepo roots](https://render.com/docs/monorepo-support).
Render's native Go runtime tracks stable Go releases; confirm its build log meets
the version required by `go.mod`. [Supported runtimes](https://render.com/docs/language-support).

The pre-deploy hook applies migrations with the migration URL; a failure must stop
the release. This hook currently requires a paid Web Service plan. If you choose a
plan without it, run a controlled migration job from an authorised environment
before the API release and verify success. Do not run migrations during the image
or frontend build. [Render: pre-deploy lifecycle](https://render.com/docs/deploys#pre-deploy-command).

The native runtime is used here so migration/start commands run as normal
executables. The existing Docker production image is shell-free and has an API
entrypoint: do not paste a shell-based migration chain into its Docker Command and
assume it is equivalent.

## 3. Set API environment and files

Configure these in the service's Environment settings:

```dotenv
APP_ENV=production
LISTEN_ADDR=:8080
DATABASE_URL=RUNTIME_EXTERNAL_POSTGRES_URL_WITH_VERIFY_FULL
MIGRATION_DATABASE_URL=MIGRATION_EXTERNAL_POSTGRES_URL_WITH_VERIFY_FULL
CAPTURE_ENCRYPTION_KEY=NEW_BASE64_32_BYTE_KEY
JWT_ISSUER=https://YOUR_IDENTITY_ISSUER/
JWT_AUDIENCE=YOUR_API_RESOURCE_AUDIENCE
JWT_PUBLIC_KEY_FILE=/etc/secrets/jwt_public_key.pem
CORS_ORIGINS=https://YOUR_FRONTEND_HOST
IS_RENDER=true
```

Replace the placeholders with real settings. Add a Secret File named
`jwt_public_key.pem` containing the identity provider's RSA **public** key PEM.
Render makes secret files available under `/etc/secrets/`.
[Environment variables and secret files](https://render.com/docs/configure-environment-variables#secret-files).

Set the database URLs and encryption key as private backend settings, with no
`VITE_` prefix. Leave `DEV_ACCESS_TOKEN` unset. This recipe uses `DATABASE_URL`, so
do not also set `DATABASE_URL_FILE`. `MIGRATION_DATABASE_URL` is a deployment helper
variable, not a setting read directly by the Go configuration loader; the pre-deploy
command supplies it as `DATABASE_URL`. The start command removes it from the API
process environment. For stricter separation, use a dedicated CI migration job
instead of storing the migration credential on the API service.

Deploy and inspect the build/pre-deploy logs. After the migration role has created
the schema, ensure the runtime role has its DML grants, then check:

```text
https://YOUR_API_SERVICE.onrender.com/health/live
https://YOUR_API_SERVICE.onrender.com/health/ready
```

Both should return 200. A readiness failure with a successful migration usually
means the runtime URL, network access, TLS, or role permissions need attention.
When reminder email configuration is complete, `/health/cron` reports whether the
internal reminder scheduler is healthy. Render probes the health path frequently.
Use `/health/live` for that path to avoid waking the database on each probe.
Check `/health/ready` manually when diagnosing database availability. See
[review reminder setup](review-reminder-setup.md).

## 4. Host the React UI on Render

Create a **Static Site** from the same repository:

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Build Command | `npm ci && npm run build` after the lockfile is committed |
| Publish Directory | `dist` |
| `NODE_VERSION` | `22` to use current patches in that major, satisfying 22.12+ |
| `VITE_API_BASE_URL` | `https://YOUR_API_SERVICE.onrender.com` |

Static sites are served through Render's CDN; the Docker Nginx file is not used.
[Static site setup](https://render.com/docs/static-sites),
[Node version selection](https://render.com/docs/node-version).

Leave off `/api` and `/v1` from the direct API base. Update API `CORS_ORIGINS` to the
exact Static Site origin, then redeploy/restart the API as needed. Preview origins
must be individually allowed; the backend does not accept wildcard origins.

In the static site’s **Redirects/Rewrites** settings, add a **Rewrite** from `/*`
to `/index.html`. This serves the app for direct visits and refreshes on paths such
as `/analytics`. Existing hash links are converted to clean paths by the app. Set
a custom domain in the provider when ready and update CORS and identity-provider
URLs to match it.

Alternatively, skip this step and follow the Vercel guide for the frontend.

## 5. Enable a beta capture account

Connect the hosted website using a compatible production account token and obtain
the user UUID from `/v1/me`. From an operator-controlled Render shell/job with the
required database privileges, run:

```sh
./bin/admin -user USER_UUID -days 30
```

Refresh the website and create an iPhone key under Connections. This is a manual
beta grant; there is no live payment adapter yet.

The direct iOS capture endpoint is:

```text
https://YOUR_API_SERVICE.onrender.com/v1/captures
```

Follow the [Shortcut test procedure](ios-shortcuts.md#test-before-enabling-automation).

## Releases and troubleshooting

Deploy compatible schema changes before the corresponding API, then build the UI
with the correct API base. Keep one API instance initially because its rate limiter
is per process. The capture route is synchronous; a background worker is optional
and is not a requirement for this deployment.

| Symptom | Check |
| --- | --- |
| Go build fails immediately | Runtime version, committed `go.sum`, dependency availability, and the local tests |
| `production database requires verified TLS` | External database hostname and `sslmode=verify-full` in both URLs |
| `read JWT_PUBLIC_KEY_FILE` | Exact secret filename/path, PEM contents, and file permissions |
| Browser receives `origin_forbidden` | Exact frontend HTTPS origin in `CORS_ORIGINS`, including preview/custom domains |
| UI works but Connect fails with HTML/404 | Set the absolute Go API base; a static site has no automatic `/api` proxy |
| Capture returns 403 | Production entitlement and credential scope, rather than the website's demo state |
| Delayed first capture after idle | Review the chosen service plan's idle/suspension behaviour and test the Shortcut's timeout/retry handling |

Avoid quoting a fixed monthly price from this guide: compute, database, backups,
bandwidth, and builds depend on current plans and usage.
