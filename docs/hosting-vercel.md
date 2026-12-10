# Host the Spendora React UI on Vercel

This guide deploys `frontend/` to Vercel and connects it to the existing Go API on
[Render](hosting-render.md) or [AWS](hosting-aws.md). Read the
[shared configuration and authentication notes](README.md) first.

Vercel supports Vite applications and also offers Go Functions. This repository's
Go backend is currently a long-running HTTP process, with separate migration,
admin, and worker binaries. Hosting that backend as Go Functions would require an
explicit adaptation; the steps below leave its existing server model on an API
host. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite),
[Go Functions runtime](https://vercel.com/docs/functions/runtimes/go).

## 1. Prepare the API

Deploy the API and database using one of the other guides. Verify the public API's
readiness endpoint before connecting the UI:

```text
https://api.example.com/health/ready
```

Use this public HTTPS address, not a Render internal address, Docker service name,
or `localhost`. The deployed browser must be able to reach it.

## 2. Import the frontend project

In Vercel, add a project and import `BhuvanSharefile/Spendora`. Configure:

| Setting | Value |
| --- | --- |
| Framework Preset | Vite |
| Root Directory | `frontend` |
| Install Command | `npm ci` after the npm lockfile is committed |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js | A supported LTS major satisfying `frontend/package.json`, for example current 22.x patches |

Commit and review `frontend/package-lock.json` before choosing `npm ci`. This is a
static frontend deployment; it does not use the frontend Dockerfile or run Vite's
development server on Vercel. The current build command includes TypeScript checking.

## 3. Choose one API routing mode

### Option A: call the API directly

This is the simplest configuration. Set in the Vercel project's environment:

```dotenv
VITE_API_BASE_URL=https://api.example.com
```

Set the API host's environment to allow the deployed website:

```dotenv
CORS_ORIGINS=https://YOUR_PROJECT.vercel.app,https://app.example.com
```

Use actual origins without paths or trailing slashes. If using only one domain,
include only that origin. Rebuild the frontend after changing its API base.

Do not put access tokens, capture keys, database URLs, or encryption keys in Vercel's
`VITE_` settings: these values become public browser configuration. Keep secrets on
the API host. The optional `VITE_AUTH_LOGIN_URL` is only a public provider link;
the account-token connector remains the implemented login workflow.

For iOS in this mode, use:

```text
https://api.example.com/v1/captures
```

### Option B: keep `/api` on the website domain

If you want one website domain for API requests too, add the following file as
`frontend/vercel.json`, replacing the backend hostname:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://api.example.com/:path*"
    }
  ]
}
```

Set `VITE_API_BASE_URL=/api` and deploy again. Vercel's external rewrite forwards
requests to the API. This is a proxy rather than a 301/302 redirect; the prefix is
removed by the destination mapping. [Vercel external rewrites](https://vercel.com/docs/routing/rewrites).

The file above is an example to add when choosing this option; it is not already
installed by this documentation change. Configure an SPA fallback to `/index.html`
for clean UI paths such as `/budgets`, while preserving any `/api` proxy rule and
static assets. Direct visits and refreshes require that fallback.

Keep the website origin in backend `CORS_ORIGINS` because browser requests may
arrive with their original Origin header. Verify POST bodies and Authorization,
Idempotency-Key, and If-Match headers end to end. Do not place protected API routes
under a static caching rule or add a GET-only forwarding rule.

In this mode, the iOS endpoint can be:

```text
https://app.example.com/api/v1/captures
```

The direct API endpoint still works. Deployment protection or other interactive
website access challenges must not block the endpoint used by the Shortcut.

## 4. Verify the UI and capture flow

1. Open the deployed website. Demo charts should render before any API connection.
2. Click Connect workspace and supply a valid production account access token.
3. Add starter categories and accounts in Settings if the database is new.
4. Save an expense, edit it, create a budget, reload, and reconnect to check persistence.
5. Inspect browser Network requests: they should target the selected API routing
   mode and return JSON, with no CORS/preflight failures.
6. With capture access enabled, create a key and follow the
   [iOS test steps](ios-shortcuts.md#test-before-enabling-automation).

Preview deployments need particular care: do not automatically connect every
preview to production data. Use a separate staging API/database and allow its exact
preview/test origins. Test custom-domain routing after attaching the domain.

## Common failures

| Symptom | Fix |
| --- | --- |
| Dashboard works with sample data but Connect fails | Verify API health, token compatibility, API base, and CORS separately |
| `/api/v1/me` returns the website HTML | Use Option A or install the Option B external rewrite |
| `/v1/v1/...` or `/api/v1/...` reaches Go directly | Remove `/v1` or `/api` from a direct Go API base |
| Changes to the API base have no effect | Make a new frontend deployment; Vite configuration is embedded at build time |
| 401 after reload | The account token is intentionally held only in tab memory; reconnect |
| Shortcut receives a login/protection webpage | Use the public API address or remove interactive protection from the intended capture endpoint |

This guide does not create a Vercel project, deploy a Go Function, implement signup,
or publish a Shortcut. It documents how to host and connect the current source.
