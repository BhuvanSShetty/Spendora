# Capture now, review now or later

This is the intended Spendora experience clarified on 5 December 2026. It extends
the basic capture instructions. The immediate iOS review interaction and email
reminder delivery described here are requirements, not completed features.

## User journey

1. A bank SMS arrives. The user's Message automation matches the sender/transaction
   wording and submits it to Spendora.
2. The backend parses the message and saves the transaction as `needs_review`.
   Saving happens **before asking the user any questions**. A parsing failure saves
   a `needs_input` capture instead, without inventing an amount or transaction.
3. Once saving succeeds, offer **Review now** or **Add later**.
4. Review now lets the user check/correct the amount, choose one of their own
   categories, and optionally add remarks. Save updates the existing transaction
   and changes its review status to `confirmed`.
5. Add later, cancellation, or dismissal leaves the transaction as `needs_review`.
   It remains in the website Review inbox. No second transaction is created later.
6. At the user's configured evening time, send an email only when items still need
   review. The user follows its link to the website and finishes them there.

Example of the intended review content:

```text
Spendora · Expense saved

Merchant: Corner Café
Amount:   ₹450.00       [editable]
Category: Choose from my categories
Remarks:  Optional

[Save]                 [Add later]
```

Choosing a category and confirming the amount completes the review. Blank remarks
are allowed and must not cause repeated reminders. A suggested category does not
silently confirm a transaction on the user's behalf. Missing amount/category data
needs an explicit correction flow rather than a fabricated default.

## How this fits iOS Shortcuts

Shortcuts can show a Review now/Add later menu, a category list, a prefilled numeric
input for the amount, and a text prompt for optional remarks. These are typically
successive system prompts; the combined form above is the product content, not a
promise of one custom form inside a notification.
[Apple menu actions](https://support.apple.com/en-gb/guide/shortcuts/apdd7bf369da/ios),
[list actions](https://support.apple.com/en-ca/guide/shortcuts/apd4dcacc115/ios),
[prefilled input prompts](https://support.apple.com/guide/shortcuts/use-the-ask-for-input-action-apd68b5c9161/ios).

The background save must finish independently of interactive prompts. Message
automations can run automatically, but that does not guarantee an editable form
will appear over any app or on a locked phone. Treat permission prompts, unlock
requirements, and cancellation as normal paths and test them on supported devices.
For an unavailable prompt, the saved transaction still waits on the website.
[Apple automation settings](https://support.apple.com/guide/shortcuts/enable-or-disable-a-personal-automation-apd602971e63/ios).

A simple Show Notification action is a system notification; it is not an editable
category/amount form. A polished custom review screen can live in the mobile
website or a future native app, reached through a supported user action.
[Apple notifications](https://support.apple.com/en-az/guide/shortcuts/apd2175adcab/ios).

## Backend support needed for immediate review

The current capture key permits only `POST /v1/captures` and
`POST /v1/capture-tests`. It cannot fetch the user's categories or update a
transaction. Do not solve this by putting a full account access token in a public
Shortcut or widening all capture keys to read expense history.

For a Shortcut-based review flow, add an explicitly limited review capability:

- Return or obtain the just-captured transaction's preview and the user's current
  category options through a narrowly authorised review context.
- Authorise amount/category/remarks changes only for that captured transaction,
  with short-lived permissions and ownership checks. This API extension needs an
  explicit scope policy; existing capture-key permissions stay unchanged until it
  is designed and implemented.
- Require version preconditions for corrections. If another client already edited
  the record, refresh it instead of overwriting those changes.
- Make retries safe and update the same transaction, preserving the original
  capture and message for comparison. Add later needs no write: it keeps the
  already-saved `needs_review` state.
- If the review permission expires, direct the user to the normal authenticated
  website Review inbox.

For a website-based immediate review, the user opens a transaction review link and
uses their authenticated website session. That needs the proper production
sign-in/session flow; the current manual token connector is only a beta workflow.
Links in notifications/emails must not contain a reusable capture key or account
access token.

## End-of-day email requirements

The reminder comes from the **backend**, so closing the website does not stop it.
Use 9:00 PM in the user's timezone as an initial product default, with an option to
change the time or disable reminders. This is an example setting, not an email
scheduled by this documentation.

Add a verified email destination, notification preference, local reminder time,
and timezone to the user's settings. The current user model does not contain a
verified email address, so this must be implemented before mail delivery.

At each user's reminder time:

1. Query the database for undeleted, posted transactions still marked
   `needs_review`, including older outstanding items. Do not count confirmed or
   excluded records, or transactions merely missing optional remarks.
2. If the count is zero, do not send a reminder.
3. If messages remain in `needs_input` without transactions, report those
   separately as messages needing attention; do not count a linked capture and
   its transaction twice. Full capture correction still needs implementation.
4. Enqueue one daily reminder per user/local date. Use a persistent delivery/outbox
   record and retry handling to prevent scheduler runs from producing duplicate
   reminders. Use the mail provider's idempotency support when available; handle an
   uncertain send result instead of assuming an external email send is atomic.
5. Send through the configured email service. Compute the count near delivery and
   make clear that it describes the queue when the email was prepared; the website
   always shows the current count.

Example email:

```text
Subject: You have 5 transactions left to review

5 saved transactions are waiting for a category or confirmation.
Review the amounts, choose your categories, and add a note if useful.

[Review pending transactions]
```

The link should open the authenticated Review inbox. Keep bank SMS text and
transaction details out of the email by default. After the user completes those
reviews, the next reminder is skipped unless more pending items exist.

The implementation needs a scheduler, a reminder job handler, mail delivery
adapter/provider configuration, settings/API/UI changes, and delivery records.
The existing worker framework can host the job handler but does not yet implement
this reminder feature. No personal ChatGPT reminder or external email was created.

## Current implementation versus remaining work

| Feature | Current state |
| --- | --- |
| Parse a supported SMS and save a pending transaction | Implemented in backend source |
| Correct amount/category/remarks on the website | Transaction edit form exists in frontend source |
| Review categories and optional remarks, or defer in the website inbox | Implemented in frontend source |
| Preserve a transaction when review is skipped | Supported by the saved `needs_review` state |
| Published SMS capture Shortcut | Not built/published yet |
| Immediate Shortcut prompts with live categories and secure update permission | Needs implementation |
| Editable amount directly in the Review inbox card | Needs UI work; currently use transaction edit |
| Verified email destination and reminder preferences | Needs implementation |
| Evening scheduler, pending-count email, and delivery deduplication | Needs implementation |

Source-only status still applies: the existing source and the intended device flow
have not been validated by running the application or a real iPhone Shortcut.

## Acceptance checks for implementation

- A supported ₹450 SMS is saved before any prompt; Add later or dismissal leaves
  exactly one pending transaction.
- Review now shows the current user's categories, accepts a corrected amount such
  as ₹425, and saves optional remarks to that same transaction.
- A successful confirmation removes the item from the pending count and updates
  spending/budget totals using the corrected amount.
- A locked phone, cancelled prompt, expired review permission, or failed update
  does not lose the original saved transaction or mark it confirmed.
- A captured message whose amount cannot be parsed has a separate correction path.
- An evening reminder includes older outstanding items, sends no email at zero,
  respects timezone/preferences, and does not duplicate on repeated job execution.
- The inbox reflects newer edits even when an earlier email contains an older count.
