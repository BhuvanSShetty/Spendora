# Review reminder setup

Review reminders are opt-in per account. Each user verifies their account email, chooses a local time and timezone in Settings, and can disable reminders. Emails list unreviewed transactions and link to the authenticated review inbox; raw bank messages are not included. Needs-input messages are counted separately.

Set the following environment variables on the API service:

- `IS_RENDER=true`: enables the reminder scheduler on Render.
- `RESEND_API_KEY`: a Resend sending API key, stored as a private secret.
- `REMINDER_FROM_EMAIL`: a sender from a verified Resend domain, for example `Spendora <reminders@example.com>`.
- `APP_PUBLIC_URL`: the public HTTPS frontend origin, without a trailing slash.

The scheduler checks at startup, at the next due reminder or retry, and when a user changes reminder settings on the same API instance. It also reconciles changes from other instances at least every six hours. Failed passes retry after five minutes. `GET /health/cron` returns 200 when the latest pass succeeded and the next scheduled pass is not overdue by more than ten minutes. It returns 503 if the scheduler is disabled, has not run, or is unhealthy. This endpoint does not query the database. The scheduler stores delivery attempts per account and local date and sends the same payload with a Resend idempotency key on retries. Resend retains idempotency keys for 24 hours; retries stop before that window expires. A user with an empty review inbox receives no reminder.

For the most timely setting changes, run one API instance. With multiple instances, a change handled by another instance can take up to six hours to be noticed. An independent scheduler is preferable for multi-instance deployments that require tighter timing.

A free Render web service sleeps when idle; its health checks do not guarantee that it will wake at a user's chosen time. Reminders can be delayed until the service wakes. Use an always-on host such as EC2, or an independent scheduler, for reliable delivery. Do not put credentials in a URL or in this repository. This feature does not send email until Resend is configured.
