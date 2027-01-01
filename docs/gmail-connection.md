# Connect Gmail bank alerts

Spendora can connect a Gmail mailbox with Google OAuth. It searches supported
bank sender domains, checks Gmail authentication results, and sends recognized
transaction alerts through the existing capture and review flow. By default,
only emails received after connection are included. Users can optionally select
**Import the last 30 days** before connecting. Later syncs run every hour
while the API is awake, and users can also choose **Sync now** under Connections.

## Google Cloud setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or
   select a project. In **APIs & Services → Library**, enable **Gmail API**.
2. Open **Google Auth platform**, configure **Branding** and **Audience**, and
   choose External for personal Gmail testing. Add your Gmail address as a test
   user in Audience. Under **Data Access**, add the Gmail read-only scope.
3. In **Clients**, create an OAuth client of type **Web application**.
4. Add the exact authorized redirect URI for your website:
   `https://spendora.bhuvans.in/api/v1/integrations/gmail/callback`
5. Set these variables on the API service. Keep the client secret on the server.

```dotenv
APP_PUBLIC_URL=https://spendora.bhuvans.in
GMAIL_OAUTH_CLIENT_ID=your-web-client-id
GMAIL_OAUTH_CLIENT_SECRET=your-web-client-secret
```

The existing encryption key must remain configured and stable. Refresh tokens
are encrypted with it. The two OAuth variables also support the existing
`_FILE` secret convention. Never put these secrets in `VITE_` variables.

Google classifies `gmail.readonly` as a restricted scope. Public production use
may require OAuth verification and a security assessment, depending on how
restricted data is handled. Testing mode is intended for the listed test users.
See [Google's scope guidance](https://developers.google.com/workspace/gmail/api/auth/scopes)
and [web server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).

## Route the callback

The browser must reach the API through the same website origin. Set
`VITE_API_BASE_URL=/api` when building the frontend and proxy `/api/` to the
Go API with the `/api` prefix removed. The included Docker nginx configuration
does this. For a separately hosted frontend, configure an equivalent reverse
proxy or external rewrite, preserving cookies and the query string. See
[the Vercel routing example](hosting-vercel.md). A direct cross-origin API URL
does not enable the Gmail connection card.

Exclude the OAuth callback query string from access logs on any additional
proxy or hosting layer. Rebuild the frontend after changing its API base and
deploy the API with migrations 010 and 011 applied.

## Try it

Sign in to Spendora, open **Connections**, optionally select **Import the last 30 days**,
choose **Connect Gmail**, and approve the Google consent screen using a test
user. Wait for the first sync or choose
**Sync now**. Check Review for captured transactions. Disconnecting removes the
stored token and attempts to revoke Google access. Existing transactions remain.

The integration accepts only configured bank domains with a passing Gmail
DMARC result. It skips messages containing common OTP or verification terms
and does not fetch attachments. Other bank sender domains can be added after
checking their authenticity. An explicit UPI reference can prevent duplicate
linked captures across sources when both captures have that reference stored.
Older captures created before migration 010 have no stored reference.

Successfully parsed message bodies from Gmail, Android SMS, and iPhone Shortcut captures
are removed from Spendora after 10 days.
A daily cleanup runs while the API is awake, so removal can occur later if it sleeps.
Unresolved messages remain available for review. Transaction details remain stored.
This does not delete messages from Gmail.
