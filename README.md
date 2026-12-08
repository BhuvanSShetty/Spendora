# Spendora

A Go/PostgreSQL backend and React expense dashboard, organised as two applications.
The frontend follows the structure of the expense workbook: transactions, spending
trend, category breakdown, transaction frequency, budget setup/dashboard, and loans.

**Current status: source only.** No dependencies, formatters, builds, tests, Docker
services, migrations, or browser previews were run. The frontend starts with
fictional sample records; no personal transaction rows, remarks, or loan names from
the workbook are bundled. This is not a verified production release.

```text
backend/                 Go module, HTTP API, jobs, migrations, Docker, API docs
frontend/                React + TypeScript + Vite application
  src/components/        Charts, transactions, settings, layout, shared UI
  src/pages/             Eight workspace screens
  src/store/             Demo/live workspace state and mutations
  src/lib/               API client, money, dates, analytics, CSV export, tests
  src/data/              Fictional sample workspace
compose.yaml             Local full-stack composition
Makefile                 Root convenience commands
```

## Frontend features

- Responsive sidebar, mobile navigation, period selectors, search, and keyboard shortcuts.
- Overview with net spending, remaining budget, daily average, recent transactions,
  review count, and category budgets.
- Daily/weekly trends with previous-month comparison, a six-month trend,
  category donut chart, transaction-frequency bars, and category insights.
- Transaction search/filter/sort, pagination, add/edit/delete, and CSV downloads.
- Budget setup and actual/budget/remaining/status views for each category.
- Review inbox with category, remarks, confirm, defer, exclude, and restore flows.
- Loan/repayment tracking in the demo; live loans remain a backend follow-up.
- Category and account creation, starter workbook categories, density preferences,
  capture key creation/revocation, and manual Apple Shortcuts request instructions.

Amounts are stored as integer paise. Aggregate totals use `bigint`. Spending
subtracts refunds and excludes income, transfers, unposted, and excluded records.
The category donut shows gross expenses before refunds and says so; net category
amounts are available in Analytics. Unreviewed posted expenses count toward spending.

## Local setup, when execution is authorised

Requirements: Node.js 22.12+, npm, and Docker Compose for the backend.

For a frontend-only demo:

```sh
npm --prefix frontend install
npm --prefix frontend run dev
```

Open `http://localhost:3000`. The demo works without an API. Its edits are saved in
this browser under `spendora.demo.v1`; Reset demo restores the sample data.

For live API integration with the Vite frontend:

```sh
cp backend/.env.example backend/.env
make backend-up
npm --prefix frontend install
npm --prefix frontend run dev
```

Use **Connect workspace** and the `DEV_ACCESS_TOKEN` from `backend/.env`.
Vite proxies `/api` to the Go API at `127.0.0.1:8080`, so no browser CORS changes are
required. Add starter categories and accounts in Settings for a fresh database.

For the complete local Docker stack instead:

```sh
cp backend/.env.example backend/.env
make up
```

The website is at `http://localhost:3000`; the API is at `http://localhost:8080`.
The frontend container serves the built React app and proxies `/api` to `api:8080`.
`make down` stops this stack and preserves its database volume.

Choose either the backend-only or full-stack composition for a local database.
They use different Compose project names and therefore different named volumes.
Starting the other composition does not migrate data from the first.

## Authentication and remaining integrations

The account connector uses the existing authenticated Go endpoints. An access token
is kept only in the active tab’s memory, never local storage. Reloading requires a
new connection. Production tokens must be valid RS256 API access tokens accepted by
the configured backend identity provider. The local development token is for local use.

An optional `VITE_AUTH_LOGIN_URL` displays a real provider sign-in link. OAuth/PKCE
callback handling, token renewal, logout at the provider, and signup are not
implemented. The token connector is the current integration workflow.

Native SMS capture apps, reminder delivery, payment checkout, live loan endpoints,
Excel import, and a distributable Shortcut template are follow-up work. The UI labels
these boundaries. Capture keys use a restricted scope and belong in request headers.
The review notice covers `needs_input` events among the API’s latest 100 captures;
source-message correction/linking still needs an endpoint.

## Validation commands, not executed

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
make backend-unit
make backend-integration
```

Frontend tests cover paise precision, large aggregates, refund/transfer/exclusion
rules, month boundaries, budget reconciliation, unequal-month chart comparisons,
and CSV formula escaping. Runtime, accessibility, and responsive visual checks
remain unverified because execution was not authorised.

Neither `frontend/package-lock.json` nor `backend/go.sum` has been fabricated.
Generate, review, and commit them during the first authorised dependency install.
Dockerfiles currently resolve dependencies at build time; move to `npm ci` once a
reviewed frontend lockfile is committed.

See [frontend setup and architecture](frontend/README.md),
[backend setup](backend/README.md), and [API reference](backend/docs/api.md).

## iPhone setup and hosting

For detailed action-by-action iPhone setup, use the
[Shortcuts README](shortcuts/README.md).

See the [setup and deployment guides](docs/README.md) for
[iOS Shortcuts](docs/ios-shortcuts.md), [AWS](docs/hosting-aws.md),
[Render](docs/hosting-render.md), and [Vercel](docs/hosting-vercel.md).
They include endpoint paths, capture-key setup, production configuration,
migrations, HTTPS, and validation steps. These are instructions; no deployment
or shared Shortcut has been published.

The intended capture experience is documented in
[Capture now, review now or later](docs/capture-review-reminders.md): save the
transaction first, allow amount/category/remarks review now or later, then email
the remaining review count at the user's evening reminder time. Immediate iOS
review and email delivery are requirements still to implement.
