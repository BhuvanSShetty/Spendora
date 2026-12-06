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

Amounts are stored as integer paise. Spending calculations subtract refunds and exclude income, transfers, unposted transactions, and excluded records. Loans and repayments are tracked separately from spending and budgets.

## Features

| Area | What you can do |
| --- | --- |
| **Transactions** | Add, edit, delete, search, filter, sort, and export transactions as CSV |
| **Overview and analytics** | View spending totals, category breakdowns, transaction frequency, and daily, weekly, or monthly trends |
| **Budgets** | Set category limits and compare actual spending with the amount remaining |
| **Loans and lending** | Record money lent or borrowed, add repayments, and view outstanding balances and payment history |
| **Categories and accounts** | Create your own categories and account labels, and choose category colors |
| **Review inbox** | Review captured transactions, add context, and confirm or exclude records |
| **Settings** | Update your display name and choose comfortable or compact transaction rows |
| **Connections** | Create capture keys and use the documented Apple Shortcuts request flow |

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

The example values are for local development. Production configuration is described in [backend/.env.production.example](backend/.env.production.example) and the [deployment guides](docs/README.md).

## API overview

The API serves routes under `/v1`. In the full stack, the frontend reaches them through `/api/v1`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health/live`, `/health/ready` | Process and database health |
| `POST` | `/v1/auth/register`, `/v1/auth/sign-in` | Local account registration and sign-in |
| `GET`, `POST` | `/v1/auth/session`, `/v1/auth/sign-out` | Restore or end a local session |
| `GET` | `/v1/me` | Read profile and capture capabilities |
| `PUT` | `/v1/me/display-name` | Update the current user's display name |
| `GET`, `POST` | `/v1/transactions` | List or create transactions |
| `GET`, `POST` | `/v1/categories`, `/v1/accounts` | List or create categories and accounts |
| `PUT` | `/v1/categories/{id}/color` | Change a category color |
| `GET`, `PUT` | `/v1/budgets`, `/v1/budgets/{month}/{category_id}` | Read and update budgets |
| `GET`, `POST` | `/v1/loans`, `/v1/loans/{id}/repayments` | Track loans and repayments |
| `GET` | `/v1/dashboard` | Read monthly dashboard totals |
| `GET`, `POST` | `/v1/captures`, `/v1/capture-credentials` | Review capture events and manage capture keys |

Authenticated API requests use bearer access tokens. Amounts use quoted integer strings in paise, so `"45000"` represents ₹450.00. Transaction and loan creation use idempotency keys for safe retries.

## Authentication

Local users register with an email and password. Local access tokens last 10 minutes, and an HttpOnly refresh cookie lasts up to seven days. The app renews the access token using that cookie. Mobile browsers also use tab session storage for the access token. Signing out revokes the local session.

Production API authentication uses RS256 tokens from a configured identity provider. Provider signup, OAuth/PKCE callback handling, token renewal, and provider logout remain to be implemented.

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

- [iOS Shortcuts setup](shortcuts/README.md) explains capture-key setup and the request flow.
- [AWS](docs/hosting-aws.md), [Render](docs/hosting-render.md), and [Vercel](docs/hosting-vercel.md) guides describe deployment options.
- [Capture and review notes](docs/capture-review-reminders.md) describe the intended review and reminder experience.

Native SMS capture apps, reminder delivery, payment checkout, Excel import, and a distributable Shortcut template remain future work.
