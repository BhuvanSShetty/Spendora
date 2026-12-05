# Set up Spendora in iPhone Shortcuts — step by step

Follow this on your iPhone. You will create a connection test, a small event-ID
helper, the capture Shortcut, and a Message automation. First make one synthetic
expense work; only then enable automatic capture for real bank alerts.

This is a manual setup guide for the current source, not a published installation
link or a flow tested on a physical iPhone. Shortcuts labels vary with iOS version;
use action search for the action names in bold. No app, Shortcut, or email reminder
was installed or scheduled by writing this README.

## What works with this setup

```text
Matching SMS arrives
    → Send its text to Spendora
    → Backend saves a supported transaction as Needs review
    → Optional Review now / Add later menu
        → Review now: open the website Review inbox
        → Add later: leave the transaction saved for later
```

The current capture key cannot fetch categories or edit transactions. Therefore,
category selection, amount correction, and remarks are saved through the website
in this guide. Native Shortcut prompts that save these edits need a limited review
API extension. End-of-day email reminders also need backend implementation. See
[the intended full review/reminder flow](../docs/capture-review-reminders.md).

## Contents

1. [Get your URLs and capture key](#1-get-your-urls-and-capture-key)
2. [Test the connection](#2-create-spendora-connection-test)
3. [Create an event-ID helper](#3-create-spendora-event-id)
4. [Build the capture Shortcut](#4-create-spendora-capture)
5. [Send one synthetic expense](#5-create-spendora-test-message)
6. [Connect incoming SMS](#6-create-the-message-automation)
7. [Add Review now / Add later](#7-optional-add-review-now--add-later)
8. [Finish reviews on the website](#8-review-and-correct-the-expense)
9. [Understand evening emails](#9-evening-email-reminders)
10. [Troubleshoot](#10-troubleshooting)
11. [Share or replace keys](#11-sharing-and-replacing-keys)

## 1. Get your URLs and capture key

### 1.1 Get a public API address

Deploy the backend first using the [Render](../docs/hosting-render.md) or
[AWS](../docs/hosting-aws.md) guide. Deploy the website as well if you want to review
expenses from your iPhone.

Write down these two values, using your actual domains:

| Value | Example only |
| --- | --- |
| API base | `https://api.example.com` |
| Website base | `https://app.example.com` |

For the direct Go API, the API base has **no trailing slash, `/api`, or `/v1`**.
If you deliberately configured a website `/api` proxy, its base is instead
`https://app.example.com/api`; the later endpoint suffixes stay the same.

`example.com` is a placeholder. `localhost` on your iPhone points to the phone,
not your computer. The local Docker/Vite addresses do not become public simply by
starting them. A public HTTPS deployment is the path used by this guide.

### 1.2 Create a real key

1. Open Spendora's website in Safari.
2. Choose **Connect workspace** and connect to your real backend account. The
   current beta uses an account access token; full provider sign-in is unfinished.
3. Open **Connections**.
4. Tap **Create capture key**.
5. Name it `My iPhone` and create it.
6. Copy the full key when displayed. It normally begins with `et_capture_`.

A key created in the demo workspace is a sample and will not authenticate. In
production, the operator must enable capture access for your account first. If
creation is disabled or returns 403, see [capture access](../docs/README.md#authentication-and-capture-access).

Treat the configured Shortcut as private because it will contain this key. Do not
put the key in a URL or share a configured copy with another user.

### Variable notation used below

When you see `[ApiBase]`, `[EventId]`, or another bracketed name, insert a **variable
token**, not those literal characters. Tap/hold the field, choose **Select Variable**
or the variable picker, then choose the named value. The selected value normally
appears as a coloured token in the editor.

After actions that produce a value, add **Set Variable** and name it as instructed.
Explicitly choose that variable in later actions rather than relying on whichever
action happened to run immediately before it.

## 2. Create `Spendora Connection Test`

This test checks credentials and access without creating an expense.

1. Open Apple's **Shortcuts** app, go to **Shortcuts**, and tap **+**.
2. Rename the shortcut to `Spendora Connection Test`.
3. Search for and add **Text**. Enter your API base, for example
   `https://api.example.com`.
4. Add **Set Variable**. Name it `ApiBase` and use that Text output.
5. Add another **Text** action and paste your real capture key.
6. Add **Set Variable**. Name it `CaptureKey`.
7. Add **Text** containing `Bearer ` followed by the `CaptureKey` variable token.
   There must be exactly one space after `Bearer`.
8. Add **Set Variable**. Name it `AuthHeader`.
9. Add **URL** containing the `ApiBase` token followed immediately by
   `/v1/capture-tests`.
10. Add **Get Contents of URL** and select that URL as its input.
11. Expand the action using its arrow or **Show More**.
12. Change **Method** from GET to **POST**.
13. Under **Headers**, add:

    | Header | Value |
    | --- | --- |
    | `Authorization` | `AuthHeader` variable |
    | `Content-Type` | `application/json` |

14. Leave the request body empty. This test needs no idempotency key.
15. Add **Show Result** with the output from Get Contents of URL.
16. Tap the run/play button. If asked, allow access to your API hostname.

Expected JSON contains:

```json
{
  "status": "connected",
  "message": "Your capture connection is working."
}
```

If you get an error, stop and fix the connection before continuing. Apple's
**Get Contents of URL** supports POST and structured JSON request bodies.
[Apple API request instructions](https://support.apple.com/en-lamr/guide/shortcuts/apd58d46713f/ios).

## 3. Create `Spendora Event ID`

Every new message needs its own UUID-format identifier. One identifier must be
used in both `client_event_id` and `Idempotency-Key`.

Do not assume **Generate UUID** is a built-in iPhone action. A third-party app can
provide it, but the helper below uses only built-in actions and needs no extra app.
[The Actions app author's explanation](https://sindresorhus.com/guides/shortcuts-generate-uuid).

### 3.1 Generate random hexadecimal text

1. Create a new Shortcut called `Spendora Event ID`.
2. Add **List**. Create these **16 separate text items**, one per row:

   ```text
   0
   1
   2
   3
   4
   5
   6
   7
   8
   9
   a
   b
   c
   d
   e
   f
   ```

3. Add **Set Variable**, name it `HexDigits`, and select the List output.
4. Add **Repeat** and change its count to `32`.
5. **Inside** the Repeat block, add **Get Item from List**.
6. Change its selection from First Item to **Random Item** and its list to the
   `HexDigits` variable.
7. Ensure **Get Random Item from HexDigits** is the last action inside the block.
8. After **End Repeat**, add **Combine Text**. Its input must be **Repeat Results**.
9. Change the separator to **Custom** and leave the custom separator completely
   empty. The result must be 32 characters with no spaces or line breaks.

Apple's list action supports random item selection.
[Apple list actions](https://support.apple.com/en-ca/guide/shortcuts/apd4dcacc115/ios).

### 3.2 Format it as the event ID

10. Add **Change Case**, choose **lowercase**, and select the combined text as input.
11. Add **Replace Text**, explicitly using the lowercased text as its input.
12. Turn **Regular Expression** on in the action's expanded options.
13. In the Find field, paste exactly:

    ```regex
    ^([0-9a-f]{8})([0-9a-f]{4})[0-9a-f]([0-9a-f]{3})[0-9a-f]([0-9a-f]{3})([0-9a-f]{12})$
    ```

14. In the Replace field, paste exactly:

    ```text
    $1-$2-4$3-8$4-$5
    ```

15. Keep Replace Text as the final action, so its text is the Shortcut's output.

This produces the UUID layout accepted by the backend, with version/variant
positions set. The randomness is for avoiding event-ID collisions; this helper is
not an authentication-token generator. Its value never replaces your capture key.

To inspect it, temporarily add **Show Result** using the replaced text. Run twice
and check you get different 36-character values with this shape:

```text
12345678-1234-4abc-8def-123456789abc
```

That displayed example is not a value to reuse in the real automation. Remove the
temporary Show Result afterward. Do not use a constant UUID for all messages.

## 4. Create `Spendora Capture`

This Shortcut receives a dictionary, submits it, and reports what happened.

### 4.1 Add connection settings

1. Create a new Shortcut named `Spendora Capture`.
2. Add the same **Text → Set Variable** pairs used by the connection test:
   `ApiBase`, `CaptureKey`, and `AuthHeader`.
3. Keep the same real API base and capture key. Replacing them in one Shortcut does
   not automatically replace them in the other.

### 4.2 Read the input dictionary

4. Add **Get Dictionary from Input**, explicitly selecting **Shortcut Input**.
5. Add **Set Variable** and call the dictionary `InputDetails`.
6. Add **Get Dictionary Value** with key `message` in `InputDetails`; add
   **Set Variable** named `MessageText`.
7. Add **Get Dictionary Value** with key `sender` in `InputDetails`; save as `Sender`.
8. Add **Get Dictionary Value** with key `message_received_at` in `InputDetails`;
   save as `ReceivedAt`.
9. Add **If** `MessageText` **does not have any value**. Inside it add **Show Alert**
   saying `No message received. Run this from the test shortcut or SMS automation.`
   Then add **Stop This Shortcut** (or **Stop and Output**, leaving output empty).
10. End the If block. Do not let an empty message continue to the network request.

**Get Dictionary Value** reads the named key from an explicitly selected dictionary.
[Apple dictionary instructions](https://support.apple.com/en-jo/guide/shortcuts/apdf01294032/ios).

### 4.3 Generate the ID and submit the capture

11. Add **Run Shortcut**, choose `Spendora Event ID`, and leave its input empty.
12. Add **Set Variable** named `EventId`, using the helper's output.
13. Add **URL**: insert `ApiBase`, then type `/v1/captures` immediately after it.
14. Add **Get Contents of URL**, explicitly selecting that URL.
15. Expand it, set **Method → POST**, and add these headers:

    | Header | Value |
    | --- | --- |
    | `Authorization` | `AuthHeader` variable |
    | `Content-Type` | `application/json` |
    | `Idempotency-Key` | `EventId` variable |

16. Set **Request Body → JSON**.
17. Add these four fields. Every value is **Text**, selected from variables:

    | JSON key — type exactly | Type | Variable value |
    | --- | --- | --- |
    | `client_event_id` | Text | `EventId` |
    | `sender` | Text | `Sender` |
    | `message` | Text | `MessageText` |
    | `message_received_at` | Text | `ReceivedAt` |

18. Do not type `[EventId]` as text and do not generate a second ID for the body.
    Both locations must receive the **same variable**.
19. Add **Set Variable** named `CaptureResponse` to store the HTTP action's output.

Use JSON fields rather than manually joining a JSON string: the SMS may contain
quotes, newlines, or currency symbols. Do not add `amount`, `category`, or `remarks`
to this capture body; the current endpoint accepts the message fields above and
parses them on the server.

### 4.4 Handle the result truthfully

20. Add **Get Dictionary Value** for `status` in `CaptureResponse`; save as `Status`.
21. Add an **If** block for `Status` equal to `linked`.
22. In that branch add **Show Notification** with title `Spendora` and message
    `Transaction saved. You can review it on the website.`
23. In Otherwise, add another If for `Status` equal to `needs_input`. Notify:
    `Message saved, but it needs details. Check Spendora before adding an expense.`
24. In its Otherwise, check `Status` equal to `ignored`. Notify:
    `Message ignored. No transaction was created.`
25. For any other result, use **Show Result** with `CaptureResponse` during setup.
    Do not label an unknown or failed response as a saved expense.

If the HTTP action itself stops with an error, later notification actions may not
run. Check the error/website rather than assuming success. `linked` means a saved
transaction; `needs_input` and `ignored` do not mean an expense was created.

## 5. Create `Spendora Test Message`

This lets you test without sending yourself a real bank SMS.

1. Create a new Shortcut named `Spendora Test Message`.
2. Add **Date**, set to **Current Date**.
3. Add **Format Date** and select that Date output.
4. Choose **ISO 8601** with time/timezone included, where available. Alternatively,
   choose **Custom** and paste this exact pattern:

   ```text
   yyyy-MM-dd'T'HH:mm:ssXXX
   ```

5. Add **Set Variable** named `ReceiptTime`.
6. Add **Dictionary** with these three Text fields:

   | Key | Value |
   | --- | --- |
   | `sender` | `SPENDORA-TEST` |
   | `message` | `Your account XX1234 debited INR 450 at ABC CAFE` |
   | `message_received_at` | `ReceiptTime` variable |

7. Add **Run Shortcut**, choose `Spendora Capture`, expand its input field, and
   explicitly select the Dictionary output.
8. Run it and grant any required first-run hostname permissions.
9. Open Spendora, connect the same account, and open **Review inbox**.
10. Confirm there is one new ₹450 transaction awaiting review. Its date follows
    the receipt timestamp in your account's timezone, so check that month if
    looking in the Transactions screen.

An ISO timestamp should look like `2026-12-05T18:30:00+05:30` or end with `Z` for
UTC. Use the generated current value, not this historical example. A plain date,
locale-formatted date, or Unix timestamp is not the required format.
[Apple date/time standards](https://support.apple.com/zh-hans/guide/shortcuts/apdfd459e13d/10.0/ios/27).

Running this test again creates a **new** event and therefore another test expense.
Remove unwanted test transactions through the website. This is not a retry test.

For a deliberate duplicate-retry check, temporarily use a fixed **new test UUID and
fixed receipt timestamp** for two requests with the exact same message/sender. You
should still get one transaction. Then restore ID generation/current timestamps
before enabling SMS capture. Changing only the UUID is not a safe retry.

## 6. Create the Message automation

Only continue after the connection and synthetic-message tests succeed.

### 6.1 Select matching messages

1. In Shortcuts, open **Automation**, then **+** or **New Automation**. In newer
   layouts, use the shortcut's **Edit → Automation** trigger controls instead.
2. Choose **Message**.
3. Configure **Message Contains** to `debited` for your first test. If selecting a
   sender is required, choose the sender you intend to test. Use a bank sender
   filter where your iOS version supports it.
4. Select **Run Immediately**, or disable **Ask Before Running**, where offered.
5. Choose a new blank automation / the editor where you can add actions. Do not
   just run `Spendora Capture` without supplying the input dictionary.

Message triggers can match sender and content; when multiple criteria are set,
they all need to match. `debited` does not also match `spent`, `paid`, or `credited`.
Add other phrases only after the first automation works, without overlapping
automations that submit one SMS twice with separate IDs.
[Apple Message trigger criteria](https://support.apple.com/en-il/guide/shortcuts/apdd711f9dff/ios).

### 6.2 Build the dictionary passed to the capture Shortcut

6. Add **Get Text from Input**, selecting the automation's **Shortcut Input** or
   incoming **Message** variable. If that token offers properties, choose its
   **Content** / message-body property. Do not select the sender as the SMS text.
7. Add **Set Variable** named `IncomingMessage`.
8. If the incoming Message exposes a receipt date, format that date as in Step 5.
   Otherwise add **Current Date → Format Date** with the same ISO/custom format.
   Save it as `IncomingReceiptTime`.
9. Add a **Dictionary** with:

   | Key | Type | Value |
   | --- | --- | --- |
   | `sender` | Text | Actual sender variable if exposed; otherwise a fixed label such as `MY-BANK` for this automation |
   | `message` | Text | `IncomingMessage` variable |
   | `message_received_at` | Text | `IncomingReceiptTime` variable |

10. Add **Run Shortcut**, choose `Spendora Capture`, expand it, and set its input
    to the Dictionary output from the previous action.
11. Save/enable the automation using **Done**, **Save**, or the equivalent control.

The current-time fallback records capture time, not necessarily actual SMS receipt
time. A delayed run around midnight can therefore assign the wrong spending date;
use the actual receipt date when exposed and correct the date on the website when
needed. The phone's clock must be correct.

### 6.3 Test the real trigger

12. For a controlled test, temporarily match a test sender and the word `debited`.
    Have a test message sent to the phone, such as the synthetic debit text above.
13. Confirm the automation receives the message **body**, sends it, and creates
    one pending transaction. Do not use an OTP or real account information for
    the first test.
14. Restore the intended bank filter and test permissions/behaviour on that device,
    including with the phone locked. Automatic triggering does not guarantee
    every interactive action can run while locked.

If the incoming variable is unclear, temporarily add **Show Result** with
`IncomingMessage` in a controlled test, then remove it before normal use. That
diagnostic displays the message on screen.
[Apple automation settings](https://support.apple.com/guide/shortcuts/enable-or-disable-a-personal-automation-apd602971e63/ios).

## 7. Optional: add `Review now / Add later`

First keep background capture working without this optional interaction. Then, in
`Spendora Capture`, add the following **inside the `Status = linked` branch and
after the successful POST**, replacing its simple success notification if desired:

1. Add **Choose from Menu** with prompt `Transaction saved. Review it now?`.
2. Add menu items **Review now** and **Add later**.
3. Under Review now, add **URL** with your website's review address:

   ```text
   https://app.example.com/#/review
   ```

4. Add **Open URLs**, selecting that URL.
5. Under Add later, add **Show Notification** saying
   `Saved for later. Find it in your Spendora Review inbox.`
6. Save the Shortcut.

Choose from Menu pauses to let the user choose a branch.
[Apple menu actions](https://support.apple.com/en-gb/guide/shortcuts/apdd7bf369da/ios).
The menu is a Shortcuts interaction, not custom buttons inside the notification.

If the phone is locked or the menu is dismissed, the successful POST has already
saved the transaction. Do not move the POST after the menu, and do not mark a
transaction confirmed merely because Review now was selected.

The existing website opens the general Review inbox, not a per-transaction deep
link. It may ask you to reconnect: its current account token stays only in a tab's
memory. Do not paste your account token into the Shortcut to work around this.

## 8. Review and correct the expense

1. Open Spendora in Safari and connect your account if necessary.
2. Open **Settings**, add starter categories or your own categories if needed.
3. Open **Review inbox** to see pending transactions from all months.
4. Select a category from your list and optionally enter remarks, then **Confirm**.
5. To correct the amount today, open **Transactions**, choose the correct month,
   and edit that transaction using its name/pencil button. Set amount, category,
   and optional remarks in the edit form, then save. This updates the same record.
6. Use **Later** if you want to finish on another visit. The transaction remains
   saved; the website's Later action currently only hides it for that visit.

The Review inbox card does not yet offer inline amount editing. Immediate category,
amount, and remarks prompts **inside Shortcuts**, with secure write-back, are also
not implemented. The current capture key cannot call `/v1/categories` or update a
transaction. Adding those prompts alone would not save their answers.

## 9. Evening email reminders

There is no end-of-day email setup to enable yet. It needs a verified destination,
user preferences, backend scheduler/job, email provider, and delivery tracking.

The required future behaviour is: at the user's evening time, email how many
transactions remain pending; skip email when that count is zero. Optional blank
remarks do not make a reviewed transaction pending. This is a backend feature, so
the website need not stay open. See [reminder requirements](../docs/capture-review-reminders.md#end-of-day-email-requirements).

## 10. Troubleshooting

| What you see | What to check |
| --- | --- |
| Connection test returns 401 | Real capture key, no extra quotes/newlines, `Bearer ` space, expiry/revocation |
| Connection test returns 403 | Active capture access for the account; not a demo key |
| Request gets HTML or 404 | Correct API base and suffix; `/api` exists only with an actual proxy |
| Cannot reach server | Public HTTPS hostname; backend running; phone network; hostname permissions |
| `idempotency_key_required` | EventId is a real variable/UUID, not the text `EventId` or `[EventId]` |
| `event_key_mismatch` | Same EventId variable in body and header |
| Event-ID helper outputs 32 characters | Regex enabled, replacement configured, and final output taken from Replace Text |
| Event-ID helper has spaces/newlines | Combine Text uses Repeat Results with an empty Custom separator |
| No Generate UUID action | Use the built-in helper in Step 3; that named action is not native on iPhone |
| Invalid sender/message | Pass the dictionary into Run Shortcut; extract message content, not the sender or a blank input |
| Invalid receipt time | ISO 8601 including seconds and timezone; use the generated date string |
| 409 after a retry | UUID reused with a changed sender/message/time; retain the original payload for a retry |
| `needs_input` | Source saved but parser could not safely create a transaction; check the original message before adding one manually |
| `ignored` | Parser detected an unsuccessful/non-transaction message; no expense is expected |
| Duplicate transactions | Overlapping triggers or rerunning the whole test/capture with newly generated IDs |
| Works manually, fails locked | Test device permissions and interaction constraints; remove optional menus from automatic capture while diagnosing |
| GET categories/edit returns 403 | Capture keys intentionally cannot access those routes; use the website |

This basic manual Shortcut has **no durable offline queue**. If the POST times out,
it may have committed: check the website before rerunning the entire Shortcut.
A safe retry reuses the original UUID, sender, message, and receipt timestamp.
Do not add an unbounded repeat loop or generate a new ID on each retry.

## 11. Sharing and replacing keys

For your own phone, keep the configured Shortcuts private. To distribute Spendora
later, create a clean template with no personal key or message data, add setup
questions, publish a real iCloud Shortcut link, and verify it on another device.
The reusable capture Shortcut also depends on the Event ID helper in this guide;
bundle that logic into the capture template before offering a single install link.

If a key is exposed or you stop using the phone, revoke it under Connections. Create
a replacement and update both `Spendora Capture` and `Spendora Connection Test`.
Creating a key does not automatically install or update any Shortcuts.

## Related documents

- [Capture API and sharing overview](../docs/ios-shortcuts.md)
- [Intended immediate review and email flow](../docs/capture-review-reminders.md)
- [Hosting and production prerequisites](../docs/README.md)
- [Exact backend API contract](../backend/docs/api.md)
