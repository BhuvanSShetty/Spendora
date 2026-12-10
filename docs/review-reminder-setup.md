# Review reminder setup

Review reminders are opt-in per account. Each user verifies their account email, chooses a local time and timezone in Settings, and can disable reminders. Emails list unreviewed transactions and link to the authenticated review inbox; raw bank messages are not included. Needs-input messages are counted separately.

Set the following environment variables on the API service:

- `RESEND_API_KEY`: a Resend sending API key, stored as a private secret.
- `REMINDER_FROM_EMAIL`: a sender from a verified Resend domain, for example `Spendora <reminders@example.com>`.
- `APP_PUBLIC_URL`: the public HTTPS frontend origin, without a trailing slash.

The backend checks for due reminders every three minutes while it is running. It stores delivery attempts per account and local date and sends the same payload with a Resend idempotency key on retries. Resend retains idempotency keys for 24 hours; retries stop before that window expires. A user with an empty review inbox receives no reminder.

A free Render web service sleeps when idle; its health checks do not guarantee that it will wake at a user's chosen time. Reminders can be delayed until the service wakes. Use an always-on host such as EC2, or an independent scheduler, for reliable delivery. Do not put credentials in a URL or in this repository. This feature does not send email until Resend is configured.
