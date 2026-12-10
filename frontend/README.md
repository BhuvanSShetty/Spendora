# Spendora frontend

React 19, TypeScript, Vite, TanStack Query, Recharts, and Lucide icons. A responsive expense workspace
that loads your records from the Go API after sign-in.

## Screens

| Screen | Features |
| --- | --- |
| Overview | Spending KPIs, monthly comparison, budget preview, recent expenses, charts |
| Transactions | Search, category/type/status filters, sorting, pagination, CRUD, CSV |
| Analytics | Daily/weekly/six-month trend, breakdown, frequency, category insights |
| Budgets | Budget dashboard, setup table, limits, remaining, over-budget status |
| Loans & lending | Record loans and repayments, check outstanding balances and history |
| Review inbox | Category/remarks, confirm, later, exclude, unresolved-capture notice |
| Connections | Capture key creation/revocation, manual Shortcut request setup |
| Settings | Categories, accounts, density, export, sign out |

The workspace opens on the current month. A local refresh cookie lasts up to seven days.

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
silently. Use `npm ci` for repeatable installs from the committed lockfile.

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
Access tokens last ten minutes. On mobile they also use tab session storage. A refresh cookie restores the session after a reload. A `capture:write`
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

`WorkspaceProvider` owns the selected period, session, workspace mutations, and toasts.
TanStack Query caches workspace data, budgets, loans, repayment history, and reminder
settings in memory. Signing out clears cached data, and saves update or invalidate the
relevant queries. Sign-in uses a mutation; credentials stay in the form and are not
passed as mutation variables. Captured-message queries run only while the viewer is
open and are removed from the cache after it closes. Form edits stay local until saved. Pages compose feature components. `lib/api.ts` translates the Go API’s
snake_case models into UI types; `lib/analytics.ts` contains spending rules;
`lib/money.ts` handles paise; `lib/export.ts` protects CSV text from formulas.

Native HTML dialogs provide focus trapping and Escape handling. Controls have
labels, navigation has active states, charts have textual descriptions, and
tabular category insights complement the visuals. The design includes desktop,
tablet, mobile, keyboard focus, and reduced-motion styles. Browser and assistive
technology checks are still required; none have been run.

Reminder delivery, account signup/session flows, Excel import, checkout,
native capture apps, and a ready-to-install Apple Shortcut remain unimplemented.

Hosting instructions: [Vercel](../docs/hosting-vercel.md),
[Render](../docs/hosting-render.md), and [AWS](../docs/hosting-aws.md).
Phone capture setup: [iOS Shortcuts](../docs/ios-shortcuts.md).
