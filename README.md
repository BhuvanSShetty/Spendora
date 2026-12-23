<p align="center">
  <img src="frontend/public/spendora-mark.svg" alt="Spendora logo" width="96" />
</p>

<h1 align="center">Spendora — Track. Budget. Understand.</h1>

<p align="center">
  <strong>A personal finance workspace for tracking transactions, understanding spending, setting budgets, and keeping loans and repayments in view.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB?style=for-the-badge&amp;logo=react&amp;logoColor=black" alt="Frontend React and TypeScript" />
  <img src="https://img.shields.io/badge/Backend-Go-00ADD8?style=for-the-badge&amp;logo=go&amp;logoColor=white" alt="Backend Go" />
  <img src="https://img.shields.io/badge/Database-PostgreSQL-4169E1?style=for-the-badge&amp;logo=postgresql&amp;logoColor=white" alt="Database PostgreSQL" />
  <img src="https://img.shields.io/badge/Build-Docker%20Compose-2496ED?style=for-the-badge&amp;logo=docker&amp;logoColor=white" alt="Docker Compose" />
</p>

---

## Contents

1. [Overview](#overview)
2. [Features](#features)
3. [Architecture](#architecture)
4. [Tech stack](#tech-stack)
5. [Project structure](#project-structure)
6. [Getting started](#getting-started)
7. [Configuration](#configuration)
8. [API overview](#api-overview)
9. [Authentication](#authentication)
10. [Tests and validation](#tests-and-validation)
11. [Integrations and deployment](#integrations-and-deployment)

---

## Overview

Spendora brings transactions, category budgets, spending trends, and loans into one workspace. Add expenses manually, review captured transaction messages, and see how your spending changes over time.

Amounts are stored as integer paise. Spending calculations subtract confirmed refunds from their chosen expense category and exclude income, transfers, unposted transactions, and excluded records. Income and refunds awaiting review are not counted in financial calculations. Refunds apply in their transaction month; they are not linked to an individual purchase. Loans and repayments are tracked separately from spending and budgets.

## Features

| Area | What you can do |
| --- | --- |
| **Transactions** | Add, edit, delete, search, filter, sort, and export transactions as CSV |
| **Overview and analytics** | View spending totals, trends, category breakdowns, and transaction frequency; choose weekly, selected-month, or all-time ranges for the breakdown and frequency charts |
| **Budgets** | Set category limits and compare actual spending with the amount remaining |
| **Loans and lending** | Record money lent or borrowed, add repayments, and view outstanding balances and payment history |
| **Categories and accounts** | Create, rename, recolor, or delete categories and create account labels |
| **Review inbox** | Review captured transactions, add context, confirm or exclude records, and inspect or dismiss messages needing attention |
| **Settings** | Update your display name, choose transaction row density, and configure review reminder emails |
| **Connections** | Create capture keys for Apple Shortcuts or connect the Android companion app |

## Architecture

```text
Browser
  │
  ▼
React + TypeScript frontend
  │  /api requests
  ▼
Go HTTP API
  │  authentication, routes, services, repositories
  ▼
PostgreSQL
  ├── users, transactions, budgets and categories
  ├── loans and repayments
  └── capture events and background jobs

Optional worker ──► PostgreSQL-backed jobs
```

The frontend is built with Vite and served by Nginx in the full Docker stack. Nginx forwards `/api` requests to the Go API. The API runs database migrations through a separate migration service before starting.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Recharts, Lucide |
| Backend | Go, PostgreSQL, pgx, JWT |
| Local infrastructure | Docker Compose, Nginx |
| Testing | Vitest and Go tests |

## Project structure

```text
Spendoraa/
├── README.md
├── compose.yaml                 # Full local stack
├── Makefile                     # Common commands
├── frontend/
│   ├── public/                  # Spendora mark and browser icon
│   ├── src/
│   │   ├── components/          # Layout, charts, transactions and shared UI
│   │   ├── pages/               # Dashboard, budgets, loans, settings and more
│   │   ├── store/               # Workspace state
│   │   └── lib/                 # API client, analytics, dates and money helpers
│   └── Dockerfile
├── backend/
│   ├── cmd/                     # API, migration, admin and worker entry points
│   ├── internal/
│   │   ├── api/                 # Server and authentication middleware
│   │   ├── controllers/         # HTTP handlers
│   │   ├── routes/              # API routes
│   │   ├── services/            # Application logic
│   │   ├── repositories/        # PostgreSQL access
│   │   └── database/migrations/ # Database schema
│   ├── docs/                    # API and architecture notes
│   └── Dockerfile
├── android/                     # Android SMS capture companion
├── apk/v1/                      # Android debug APK
├── docs/                        # Hosting and integration guides
└── shortcuts/                   # iOS Shortcuts setup
```

## Getting started

### Requirements

- Docker Desktop or Docker Engine with Docker Compose
- Git
- Node.js 22.12+ and npm for running the frontend outside Docker

### Run the full stack

```bash
git clone https://github.com/BhuvanSShetty/Spendoraa.git
cd Spendoraa
cp backend/.env.example backend/.env
make up
```

Open [http://localhost:3000](http://localhost:3000), select **Register**, and create a local account with your email and password. Each account starts with its own workspace. Add categories and account labels in **Settings**.

The frontend listens on port `3000`, the API on `8080`, and PostgreSQL on `5432` by default. If PostgreSQL's port is already in use, change `DATABASE_PORT` in `backend/.env` before starting.

```bash
make down
```

This stops the full stack while preserving its database volume.

### Run the frontend with Vite

```bash
cp backend/.env.example backend/.env
make backend-up
npm --prefix frontend install
npm --prefix frontend run dev
```

Open [http://localhost:3000](http://localhost:3000). Vite forwards `/api` requests to the local API on port `8080`. The backend-only and full-stack Compose configurations use different database volumes.

## Configuration

The local stack reads `backend/.env`. Start with [backend/.env.example](backend/.env.example).

| Variable | Purpose |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Local database configuration |
| `DATABASE_PORT` | Host port for PostgreSQL |
| `API_PORT` | Host port for the API |
| `DEV_ACCESS_TOKEN` | Local development credential and signing secret |
| `CAPTURE_ENCRYPTION_KEY` | Key used for capture data |
| `FRONTEND_PORT` | Optional host port for the Docker frontend, default `3000` |
| `RESEND_API_KEY` | Resend API key used for verification and reminder emails |
| `REMINDER_FROM_EMAIL` | Sender address on a domain verified with Resend |
| `APP_PUBLIC_URL` | Public frontend URL used in reminder links |
| `IS_RENDER` | Set to `true` to enable the in-process reminder scheduler and best-effort Render self-ping |

The example values are for local development. For production password authentication, set `APP_ENV=production`, `AUTH_MODE=password`, `SESSION_SIGNING_KEY` (a base64-encoded secret of at least 32 bytes), `DATABASE_URL`, `CAPTURE_ENCRYPTION_KEY`, and the exact HTTPS frontend origin in `CORS_ORIGINS`. Keep secrets out of source control. The [production example](backend/.env.production.example) and [deployment guides](docs/README.md) also describe the external identity-provider configuration.

Reminder emails require the three email settings above, a verified account email, and `IS_RENDER=true` with the current scheduler implementation. The scheduler wakes for due reminders and retries, and reconciles settings at least every six hours while the API process is running. The self-ping cannot wake a sleeping Render service or guarantee timely delivery. The local Docker Compose configuration does not pass the reminder settings through to the API container by default.

## API overview

The Go API serves routes under `/v1`; when using the supplied frontend proxy, prefix them with `/api` (for example, `/api/v1/transactions`). Health routes are served directly by the API. Most `/v1` routes require `Authorization: Bearer <access_token>`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health/live`, `/health/ready`, `/health/cron` | Process, database, and reminder scheduler health |
| `GET` | `/v1/auth/status` | Check sign-in configuration |
| `POST` | `/v1/auth/register`, `/v1/auth/sign-in`, `/v1/auth/sign-out` | Register, sign in, or end a password session |
| `GET` | `/v1/auth/session` | Restore a password session using its refresh cookie |
| `POST`, `DELETE` | `/v1/android/session` | Create an Android capture-only device credential or revoke the current device credential |
| `GET` | `/v1/me` | Read the current profile and capture capabilities |
| `PUT` | `/v1/me/display-name` | Update the current user's display name |
| `GET`, `POST` | `/v1/transactions` | List or create transactions |
| `GET`, `PUT`, `DELETE` | `/v1/transactions/{id}` | Read, replace, or delete a transaction |
| `GET`, `POST` | `/v1/categories`, `/v1/accounts` | List or create categories and accounts |
| `PUT` | `/v1/categories/{id}/name`, `/v1/categories/{id}/color` | Rename or recolor a category |
| `DELETE` | `/v1/categories/{id}` | Delete a category and its budgets, keeping its transactions uncategorised |
| `GET` | `/v1/budgets`, `/v1/dashboard` | Read budgets or dashboard totals for a month |
| `PUT` | `/v1/budgets/{month}/{category_id}` | Set a category budget for a month |
| `GET`, `POST` | `/v1/loans`, `/v1/loans/{id}/repayments` | List or create loans and repayments |
| `GET`, `POST` | `/v1/capture-credentials` | List or create capture keys |
| `DELETE` | `/v1/capture-credentials/{id}` | Revoke a capture key |
| `POST` | `/v1/capture-tests` | Test a capture credential |
| `GET`, `POST` | `/v1/captures` | List capture events or submit a message |
| `GET` | `/v1/captures/{id}`, `/v1/captures/{id}/message` | Read a capture or its original message |
| `POST` | `/v1/captures/{id}/remarks`, `/v1/captures/{id}/dismiss` | Add remarks or dismiss a message needing attention |
| `GET`, `PUT` | `/v1/reminders` | Read or update review reminder preferences |
| `POST` | `/v1/reminders/verification`, `/v1/reminders/verification/confirm` | Send and confirm an email verification code |
| `POST` | `/v1/reminders/test` | Send a test email to the signed-in user's verified email address; independent of the daily reminder schedule |

Password session routes are available in local mode or when `AUTH_MODE=password`. Capture and Android device credentials are restricted to submission, connection tests, and remarks on captures created by that credential; an Android credential can also revoke itself. They cannot read transaction history. Creating an Android device credential requires an account access token.

Amounts use quoted integer strings in paise, so `"45000"` represents ₹450.00. Transaction, loan, and capture submissions use idempotency keys for safe retries. The account email must be verified before review reminders can be enabled.

## Authentication

With password authentication, users register with an email and a password of at least 12 characters. Passwords are stored as salted PBKDF2-SHA256 hashes. Access tokens last 10 minutes; an HttpOnly session cookie lasts up to seven days and is used to restore access. On mobile browsers the access token is also stored in tab session storage. Signing out revokes the server session.

Production can alternatively verify RS256 tokens from an external identity provider. The frontend does not implement the full external-provider signup, OAuth callback, or token-renewal flow. Android sign-in creates a separate capture-only credential that remains valid until revoked or the user signs out on the device; it is not a long-lived account access token.

## Tests and validation

```bash
npm --prefix frontend install
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
make backend-unit
make backend-integration
```

The backend test commands use Docker. See the [frontend README](frontend/README.md) and [backend README](backend/README.md) for component-specific setup.

## Integrations and deployment

- [Android companion](android/README.md) explains setup, SMS permissions, message filtering, and builds. The repository includes a [v1 debug APK](apk/v1/Spendora-Capture.apk).
- [iOS Shortcuts setup](shortcuts/README.md) explains capture-key setup and the request flow.
- [Profile photos](docs/profile-photos.md) describes optional Neon Object Storage setup.
- Review reminders use Resend and the verified email address on the user's account. Configure the reminder time and timezone in Settings.
- [AWS](docs/hosting-aws.md), [Render](docs/hosting-render.md), and [Vercel](docs/hosting-vercel.md) guides describe deployment options. Check the authentication configuration above when using password mode; some deployment examples use an external identity provider.
