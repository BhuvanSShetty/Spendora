# Spendora frontend

React 19, TypeScript, Vite, Recharts, and Lucide icons. A responsive expense workspace
with fictional data by default and an adapter for the existing Go API.

**Source only:** dependencies, type checking, tests, builds, Docker, and visual
previews have not been executed.

## Screens

| Screen | Features |
| --- | --- |
| Overview | Spending KPIs, monthly comparison, budget preview, recent expenses, charts |
| Transactions | Search, category/type/status filters, sorting, pagination, CRUD, CSV |
| Analytics | Daily/weekly/six-month trend, breakdown, frequency, category insights |
| Budgets | Budget dashboard, setup table, limits, remaining, over-budget status |
| Review inbox | Category/remarks, confirm, later, exclude, unresolved-capture notice |
| Loans & lending | Fictional loans, repayments, outstanding and cleared states; demo only |
| Connections | Capture key creation/revocation, manual Shortcut request setup, Android preview |
| Settings | Categories, accounts, starter categories, connection, density, export, demo reset |

The 17 expense categories and workbook view types are reflected in the demo. Private
workbook rows were not imported. The default month is November 2026 with sample
records from September through early December 2026. Demo data is kept in browser
storage; live API data and tokens are not persisted there.

## Commands for later use

Run these from the repository root after execution is authorised:

```sh
npm --prefix frontend install
npm --prefix frontend run dev
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
```

Node.js 22.12+ is required. Dev uses port 3000 and refuses to choose another port
silently. No package lock is included because dependency resolution has not run.
After reviewing the first install and lockfile, use `npm ci` in repeatable builds.

## API configuration

Optional: copy `frontend/.env.example` to `frontend/.env.local`.

- `VITE_API_BASE_URL` defaults to `/api`. Vite and the provided Nginx configuration
  proxy this prefix to the Go API. The frontend adapter uses the existing `/v1/...`
  endpoints without backend route changes.
- `VITE_AUTH_LOGIN_URL` is an optional real identity-provider login link. It does
  not implement OAuth callbacks or token exchange. Full account-token connection
  remains the supported workflow for this source implementation.
- `VITE_` variables are public build-time configuration. Never put an access token,
  capture key, database password, or other secret in them.

In local mode, start the backend and connect with its `DEV_ACCESS_TOKEN`. In
production, configure RS256 token validation as described in `backend/README.md`.
The account token stays in memory until disconnect or reload. A `capture:write`
Shortcut key cannot read the dashboard.

The connector loads every transaction page, rejecting an incomplete load after 200
pages rather than showing partial financial totals. Budgets are loaded for the
selected month. The latest 100 capture summaries are loaded for the review notice.
Changing a month keeps the prior view if its budget request fails. Saves retain
form input on error, use integer paise strings, use version preconditions for edits,
and reuse create idempotency keys for an unchanged payload during ambiguous retries
in the same connection. After reload/reconnect, refresh and check the ledger before
retrying an uncertain create. Category/account creation is not idempotent.

The charts currently aggregate loaded transactions in the browser. Server dashboard
aggregation can replace this for larger datasets without changing the screens.
The UI supports INR and follows the backend’s per-record amount limit. Monetary
totals remain exact; chart coordinates are approximate floating-point rupees.

## Docker packaging

The root `compose.yaml` supplies the API network and frontend at port 3000. The
frontend production image runs Nginx as UID 101 on port 8080, serves the SPA, and
proxies `/api/` to the Docker service `api:8080`. It requires that service name on
the same network; it is not a standalone API deployment.

```sh
docker build --target test -t spendora-frontend-tests frontend
docker run --rm spendora-frontend-tests
docker build --target production -t spendora-frontend:release frontend
```

Build arguments `VITE_API_BASE_URL` and `VITE_AUTH_LOGIN_URL` override the public
configuration for a production bundle. Supply HTTPS termination and the deployed
API routing outside the container. The root Compose file is for local development;
backend production configuration remains in `backend/compose.production.yaml`.

## Source organisation

`WorkspaceProvider` owns the selected period, isolated demo/live state, mutations,
and toasts. Pages compose feature components. `lib/api.ts` translates the Go API’s
snake_case models into UI types; `lib/analytics.ts` contains spending rules;
`lib/money.ts` handles paise; `lib/export.ts` protects CSV text from formulas.

Native HTML dialogs provide focus trapping and Escape handling. Controls have
labels, navigation has active states, charts have textual descriptions, and
tabular category insights complement the visuals. The design includes desktop,
tablet, mobile, keyboard focus, and reduced-motion styles. Browser and assistive
technology checks are still required; none have been run.

Live loans, reminder delivery, account signup/session flows, Excel import, checkout,
native capture apps, and a ready-to-install Apple Shortcut remain unimplemented.
The Android notification is explicitly a sample, not an installed integration.

Hosting instructions: [Vercel](../docs/hosting-vercel.md),
[Render](../docs/hosting-render.md), and [AWS](../docs/hosting-aws.md).
Phone capture setup: [iOS Shortcuts](../docs/ios-shortcuts.md).
