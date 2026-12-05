# iOS Shortcuts: send a transaction message to Spendora

For action-by-action iPhone instructions, start with the
[Shortcuts setup README](../shortcuts/README.md). It includes the event-ID helper,
connection test, synthetic-message test, SMS trigger, and optional website review menu.

## What the user installs

The intended product flow is **save first → Review now / Add later → evening email
for anything still pending**. See [capture, review, and reminder requirements](capture-review-reminders.md)
for the editable amount, personal category list, optional remarks, iOS interaction
limits, and remaining implementation work. The basic POST setup below is only the
capture part of that experience.

One reusable **Send to Spendora** Shortcut can submit messages for every user. It
uses one common API endpoint and the installing user's own `capture:write` key.
The shared template must contain an empty key field, not the publisher's real key.

Apple supports sharing a Shortcut through an iCloud link and adding import/setup
questions to personalise it. The link installs the Shortcut's actions. The user
then configures their Message automation on their own phone.
[Apple: sharing shortcuts](https://support.apple.com/en-gb/guide/shortcuts/apdf01f8c054/ios).

The backend and the website's capture-key UI exist in source. A tested Shortcut
artifact and public installation link have **not** been created or published yet.
This document specifies how to assemble and test them.

## Addresses and authentication

Prefer the direct public API address for phone capture:

```text
https://api.example.com/v1/captures
```

If the website has a configured `/api` reverse proxy, this also works:

```text
https://app.example.com/api/v1/captures
```

See [hosting guides](README.md) to obtain the real HTTPS address. A Vercel/Render
static website does not automatically proxy `/api`. Opening an endpoint in Safari
does not submit a POST; the Shortcut must construct the request.

In Spendora, connect your account, open **Connections**, and create a key such as
`My iPhone`. Save the full key when shown: it cannot be retrieved later. Production
capture access must first be enabled by the beta operator or a future billing flow.
The key expires and can be revoked. It can submit captures and test its connection;
it cannot read spending history or create additional keys.

## Build the reusable Shortcut

Create a Shortcut called **Send to Spendora** in Apple's Shortcuts app. Add a Text
action for the API base, for example `https://api.example.com`, and another for the
capture key. Configure these as setup questions before sharing. A product-specific
release can fix the base URL and ask only for the user's key.

The capture key is saved in the installed Shortcut's configuration; treat that
configured copy as a credential. Do not re-share a configured copy. The website
never puts the key in the endpoint URL.

Have the Shortcut receive a dictionary containing:

| Input | Meaning |
| --- | --- |
| `sender` | Bank sender identifier, or a fixed bank label supplied by the automation |
| `message` | Received SMS content as text |
| `message_received_at` | Message receipt time, formatted as ISO 8601 with a timezone |

The Message automation supplies these values. For a manual test, use a Dictionary
action with a synthetic bank message. If input is missing, stop and show a clear
instruction rather than submitting an empty capture.

Add the request actions:

1. Generate a UUID-format event ID once and save it as `Event ID`. Use the built-in
   helper from the [setup README](../shortcuts/README.md#3-create-spendora-event-id)
   or a compatible UUID provider; `Generate UUID` is not a built-in iPhone action.
   The backend normalises UUID case.
2. Create a Dictionary with the four JSON fields below. Use Dictionary values and
   JSON Request Body fields instead of interpolating the raw SMS into JSON text;
   this preserves quotes, currency symbols, and line breaks correctly.
3. Add **Get Contents of URL** with URL `API_BASE/v1/captures`, method **POST**, and
   Request Body **JSON**. Set the headers shown below.
4. Read the returned dictionary and display a result based on `status`.

Apple documents POST and JSON bodies in this action.
[Apple: API requests](https://support.apple.com/en-lamr/guide/shortcuts/apd58d46713f/ios).

Headers:

```text
Authorization: Bearer YOUR_CAPTURE_KEY
Content-Type: application/json
Idempotency-Key: EVENT_UUID
```

JSON body template — substitute variables for every placeholder:

```json
{
  "client_event_id": "EVENT_UUID",
  "sender": "BANK_SENDER",
  "message": "RECEIVED_SMS_TEXT",
  "message_received_at": "ISO_8601_MESSAGE_RECEIPT_TIME"
}
```

`EVENT_UUID` must be a real UUID, identical in the body and header. Use the actual
message receipt time when the trigger exposes it. If the device workflow only
provides the current time, that is an approximate capture time; delayed processing
can then assign the transaction to a different date. Do not silently replace an
available receipt timestamp with the time of a later retry.

## Connect the Message automation

On the user's iPhone:

1. Open Shortcuts → Automation and create a Message automation.
2. Choose a bank sender or a suitable transaction phrase such as `debited`.
3. Extract the received Message's content as text and its receipt date when
   available. Put them into the input dictionary above. Use the actual sender if
   available; otherwise configure a fixed sender label for that bank's automation.
4. Add **Run Shortcut**, choose **Send to Spendora**, and pass the dictionary as input.
5. Select immediate execution where the installed iOS version offers it, then
   complete any first-run permissions and test on that specific device.

The Message trigger supports sender and message-content criteria. Multiple criteria
must all match; if you need an OR across phrases, use separate automations or a
broader trigger followed by explicit checks. Avoid overlapping automations that
submit the same message twice with different UUIDs.
[Apple: communication triggers](https://support.apple.com/en-euro/guide/shortcuts/apdd711f9dff/ios).

This captures matching incoming messages through the user's automation. It does not
give a website or third-party iOS app unrestricted SMS inbox access, and it does not
import historical messages. Device, permission, connectivity, and locked-screen
behaviour still need validation on the supported iOS versions.

## Handle results and retries

| Result | Meaning / user-facing action |
| --- | --- |
| HTTP 201, `status: linked` | Capture and transaction are committed. Say “Saved for review.” |
| HTTP 201, `status: needs_input` | Source was saved but no transaction could be created. Say “Message needs details.” |
| HTTP 201, `status: ignored` | Source was saved and intentionally ignored by the parser. Do not say an expense was created. |
| HTTP 401 | Key is invalid, expired, or revoked. Reconnect the Shortcut. |
| HTTP 403 | Key scope or capture entitlement does not permit the action. Check account access. |
| HTTP 409 | Event UUID was reused for a different payload/operation. Inspect the saved event; do not blindly generate another UUID. |
| HTTP 422 | Sender/message/time/UUID is invalid, or the header UUID differs from the body. |
| HTTP 429 | Wait at least the response's `Retry-After` interval before retrying. |
| Timeout / connection failure | Commit status is uncertain. Retry with the same UUID and exact same payload. |

The capture endpoint processes synchronously and returns 201 after database commit.
An exact retry returns the original result with `Idempotent-Replay: true`.

Generating a new UUID every time the entire Shortcut is rerun is **not** a reliable
retry mechanism. For a durable retry feature, save the event UUID and full payload
to a user-approved local queue before making the network request, and delete them
only after a successful response. Protect that queue because it contains SMS data.
That queue and retry implementation are still to be built and tested; a basic POST
Shortcut does not guarantee offline delivery. Do not retry every kind of error.

The current website supports reviewing a linked capture's transaction later.
The intended immediate Review now/Add later prompts and email reminder are described
in the [review-flow requirements](capture-review-reminders.md); they are not part
of the existing capture endpoint alone. Open Spendora's Review inbox to add category and remarks.
`needs_input` correction/linking is not implemented; for now check the original
message and add the expense manually when needed. Capture idempotency protects
retries of one event, not two distinct bank alerts for the same payment.

## Test before enabling automation

First use **Get Contents of URL** to send an authenticated POST to:

```text
https://api.example.com/v1/capture-tests
```

It needs `Authorization: Bearer YOUR_CAPTURE_KEY`, no body, and no idempotency key.
A 200 `connected` response confirms the key and capture access. It does not create
an expense.

Then send a synthetic message to `/v1/captures` using a new UUID and the current,
correctly formatted receipt time:

```text
Your account XX1234 debited INR 450 at ABC CAFE
```

Verify that a ₹450 transaction appears for review. Submit the **same UUID and
payload** again and check that the transaction count stays unchanged. Test remarks
containing quotes/newlines, permission prompts, a locked phone, no network, and a
revoked key. Use synthetic data before trying real bank alerts.

## Publish the installation link

Once the Shortcut is tested:

1. Make a clean template with no real key, messages, or personal bank identifiers.
2. Add the setup questions for the endpoint/key and save it.
3. Use the Shortcut's sharing controls to copy its iCloud link.
4. Verify the link on a second device/account and confirm setup questions appear.
5. Place that real link behind **Add Spendora Shortcut** on the website, beside a
   concise Message automation setup guide and a connection test.

The share URL will have the form `https://www.icloud.com/shortcuts/SHORTCUT_ID`.
That is an installation link; the capture endpoint is the URL used by the installed
Shortcut. Do not invent a Shortcut ID or put a user's capture key in a shared link.

Current website setup: [Connections source](../frontend/src/pages/ConnectionsPage.tsx).
Backend contract: [API reference](../backend/docs/api.md#capture).
