# Implemented API

All `/v1` routes require `Authorization: Bearer TOKEN`. Local mode uses the configured
development token. Production accepts a valid RS256 JWT access token with the configured
issuer/resource audience. Shortcut tokens start with `et_capture_` and have write-only
capture access; they cannot read expenses or create additional credentials. They may add remarks only to their own still-pending captures.

The implementation uses bearer authentication only. Website cookie sessions, signup,
and provider redirects are not implemented in this version.

## Routes

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health/live` | Public process health |
| GET | `/health/ready` | Public DB readiness |
| GET | `/health/cron` | Public reminder scheduler health; 503 when disabled, stale, or the latest run failed |
| GET | `/v1/me` | Profile and capture capability |
| GET / POST | `/v1/categories` | List/create categories |
| PUT | `/v1/categories/{id}/name` | Rename an owned category |
| GET / POST | `/v1/accounts` | List/create accounts |
| GET / POST | `/v1/capture-credentials` | List metadata/create key; creation requires access |
| DELETE | `/v1/capture-credentials/{id}` | Revoke a key |
| POST | `/v1/capture-tests` | Test authentication and capture entitlement |
| POST | `/v1/captures` | Persist and parse a capture; ignored messages omit their encrypted source payload |
| POST | `/v1/captures/{id}/remarks` | Add optional remarks to a pending capture created by the same capture key |
| GET | `/v1/captures` | Most recent 100 capture summaries; full user token only |
| GET | `/v1/captures/{id}` | Capture summary; full user token only |
| GET / POST | `/v1/transactions` | Cursor list / idempotent manual creation |
| GET / PUT / DELETE | `/v1/transactions/{id}` | Read / full replacement / soft delete |
| GET | `/v1/budgets?month=YYYY-MM` | Category budgets |
| PUT | `/v1/budgets/{month}/{category_id}` | Create with version 0; update with current version |
| GET | `/v1/dashboard?month=YYYY-MM` | Posted spending/refunds/category totals and budgets |

Money fields use **quoted integer strings in paise**, never floats. A value of
`"45000"` means INR 450.00. All supported transactions use INR. Domain limits are
1 to 1,000,000,000,000 paise per transaction; budgets also permit zero.

## Category

```http
POST /v1/categories
Authorization: Bearer USER_TOKEN
Content-Type: application/json
```

```json
{"name":"Food","kind":"expense","color":"#0F766E"}
```

Kinds are `expense` or `income`. Duplicate names within a user's kind return 409.
The response includes the category UUID. A transaction can only reference an owned,
compatible category; refunds use expense categories and transfers have no category.

```http
PUT /v1/categories/{id}/name
Authorization: Bearer USER_TOKEN
Content-Type: application/json
```

```json
{"name":"Groceries"}
```

Names are trimmed and must contain 1–80 characters. Renaming to a name already used
by the same user for the same kind returns 409.

## Manual transaction

```http
POST /v1/transactions
Authorization: Bearer USER_TOKEN
Idempotency-Key: 9e049b92-98dc-43c5-b975-cc86bdd78c2f
Content-Type: application/json
```

```json
{
  "account_id": null,
  "category_id": null,
  "amount_minor": "45000",
  "currency": "INR",
  "kind": "expense",
  "transaction_date": "2026-12-05",
  "merchant": "ABC Cafe",
  "remarks": "Lunch",
  "review_status": "needs_review"
}
```

Returns 201, the record, and `ETag: "1"`. Kinds are `expense`, `income`, `transfer`,
`refund`. Review states are `needs_review`, `confirmed`, `excluded`. Confirming a
record does not require remarks. The current implementation permits intentional
uncategorised confirmation; enforce a category in the UI if desired.

`PUT` sends the complete editable transaction object and requires `If-Match: "1"`.
It returns version 2. Missing preconditions return 428; stale versions return 409.
`DELETE` also requires `If-Match` and returns 204 on success.

Listing supports `from`, `to` (inclusive YYYY-MM-DD), `category_id`, `review_status`,
`limit` (1-100), and `cursor`. Results contain `items` and, when present, `next_cursor`.
Keep filters unchanged while following a cursor.

## Shortcut credential

```http
POST /v1/capture-credentials
Authorization: Bearer USER_TOKEN
Content-Type: application/json
```

```json
{"name":"My iPhone","expires_in_days":365}
```

Returns the credential metadata and `token` once. Expiry must be 1-365 days. Put the
token in the Shortcut's Authorization header, not a URL. The public Shortcut template
must have no personal key. Do not log or share configured Shortcuts containing keys.

`POST /v1/capture-tests` with the key needs no body and returns a connection result.

## Capture

```http
POST /v1/captures
Authorization: Bearer et_capture_YOUR_KEY
Idempotency-Key: a0929535-ea04-477a-a34f-d8c41925a2d1
Content-Type: application/json
```

```json
{
  "client_event_id":"a0929535-ea04-477a-a34f-d8c41925a2d1",
  "sender":"BANK-SENDER",
  "message":"Your account XX1234 debited INR 450 at ABC CAFE",
  "message_received_at":"2026-12-01T12:30:00+05:30"
}
```

Use the actual message receipt timestamp. The UUID header must equal `client_event_id`.
Keep both the UUID **and payload** unchanged across retries. Each distinct message
needs a distinct UUID. The authenticated credential determines ownership/source.

Returns **201 after synchronous processing and commit**, not an unbacked asynchronous
acceptance. Response fields: `id`, `client_event_id`, `status`, optional `reason`,
`transaction_id`, `received_at`. Status is `linked`, `needs_input`, or `ignored`.

Messages matching the parser's ignored terms (including OTP, verification-code, and
failed/declined wording) still return 201 and retain the capture status, reason, and
idempotency receipt, but their encrypted source message is not stored. Other captures
retain the encrypted source payload as before. Retries return the original response
and `Idempotent-Replay: true`. Reusing a key with another payload/operation returns
409. Concurrent retries are serialized.
Separately generated alerts for the same payment still need explicit future matching;
never merge solely on amount/date. Maximum request size is 16 KiB; message is at most
8192 bytes. Non-ignored raw source payloads are encrypted and are not returned by
these APIs.

## Capture remarks

After a capture returns `status: linked`, the same capture key may call
`POST /v1/captures/{id}/remarks` with `{"remarks":"Lunch"}`. The expense
remains `needs_review`. An empty remark leaves it unchanged. Retrying the same
remark is safe; a different existing remark or an already reviewed expense
returns a conflict so that a later edit is not overwritten. A different key
cannot add remarks, even when it belongs to the same user.

## Budget

```http
PUT /v1/budgets/2026-12/CATEGORY_UUID
Authorization: Bearer USER_TOKEN
Content-Type: application/json
```

```json
{"limit_minor":"100000","expected_version":0}
```

Version 0 means create only; conflicting creation returns 409. Update by sending the
current returned version. Only owned expense categories accept budgets.

## Dashboard accounting

Only posted, undeleted, non-excluded expenses/refunds count in spending.
Unreviewed expenses count; transfers and income do not. `net_spending_minor` is
expenses minus refunds; `remaining_minor` is total category budgets minus net spending.
Refunds are recognised on their own transaction date in this first version.
Category totals and cards are read in one repeatable-read DB snapshot.

## Errors

```json
{"error":{"code":"conflict","message":"Version or idempotency key conflicts with an existing record."}}
```

401 invalid authentication, 403 insufficient scope/inactive capture access, 404 absent
or foreign-owned resource, 409 conflict, 413 oversized input, 415 wrong content type,
422 validation, 428 missing version, 429 rate limit, 500 internal failure.
Rate limits return `Retry-After`. Error responses omit raw database details and messages.
