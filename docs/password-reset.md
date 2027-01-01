# Password reset

Password sign-in users can select **Forgot password?** on the sign-in page. Spendora emails a single-use link that expires after 30 minutes. Resetting the password revokes the account's local sign-in sessions.

The flow uses the existing email configuration on the API service.

- `APP_PUBLIC_URL` must be the public HTTPS frontend origin, such as `https://spendora.bhuvans.in`.
- `RESEND_API_KEY` must be a Resend API key with permission to send email.
- `REMINDER_FROM_EMAIL` must be a sender on a domain verified in Resend.

Deploy the API and frontend together. The API migration creates the password reset table. The feature is available when password authentication is enabled.

The request screen gives the same confirmation for registered and unregistered addresses. If delivery fails, check the API logs for `password reset email delivery failed` and the Resend delivery logs.
