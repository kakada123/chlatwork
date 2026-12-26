# Income and expenses on the calendar, for encrypted accounts

**Status:** implemented and tested locally. Not deployed.

An account without a vault sees its amounts on the Khmer calendar directly, as before. An account with a vault
cannot: the calendar is a public tool with ads and analytics, and it may live on another origin
(`calendar.chlatwork.com`). Decrypted amounts are never sent there.

Instead the Expense Tracker application serves the same calendar itself, as a protected page:

```mermaid
flowchart LR
  C[Khmer calendar<br/>any origin, public] -- "toggle on + account has a vault:<br/>full page navigation, no data" --> P
  subgraph Expense Tracker origin
    P[/tools/expense-calendar<br/>protected page/] --> V[Unlocked vault<br/>keys in memory]
    V --> D[Decrypt, total, add, edit, delete]
  end
  P -- "hide amounts: back, with money=off" --> C
```

| Question | Answer |
| --- | --- |
| Where is data decrypted? | Only in the document at `/tools/expense-calendar`, on the Expense Tracker's origin. It gets the same content security policy, `no-store` and opener isolation as the tracker, always, without a query or cookie |
| What crosses between the two calendars? | A link carrying the date, language and view. No amount, key or token |
| What does the ordinary calendar know? | That the account has a vault (`GET /api/expenses/vault` status). It never loads the vault code, and a test asserts that |
| When is the vault asked to unlock? | Only if it is locked: one tap with a passkey. In a tab that already opened the tracker, or on a trusted device, the calendar opens at once |
| What is reused? | The calendar page itself, `useCalendarFinance`, the entry dialog and `EncryptedExpenseStore`. The protected page only provides the vault's store (`VAULT_CALENDAR`) and shows the lock screen while it is closed |
| Other applications | They cannot read it: host-only cookies, `frame-ancestors 'none'`, and the device secret is only written into a navigated document |

## What the user does

1. Opens the calendar and turns on **Show income & expenses** (remembered per account, as before).
2. Is taken to the protected calendar. If the vault is locked: one tap.
3. Sees daily totals and the month summary; adds, edits and deletes entries on any date.
4. Turning the toggle off returns to the ordinary calendar and remembers that there.

After signing out, the protected calendar shows nothing and sends the visitor back to the ordinary one.

## Deployment

No database change, no environment variable, no API change. The page ships with the web app.

- The route belongs to the `expense` product (`productForPath`). If that product is canonical on its own host, the
  calendar forwards to `https://expense.chlatwork.com/tools/expense-calendar`; otherwise to the same path on the
  main site. With single sign-on enabled, the visitor is already signed in there.
- Check after release: the response for `/tools/expense-calendar` has `Content-Security-Policy` with
  `default-src 'none'` and `Cache-Control: no-store`, and loads no third-party script; no CDN rule caches it.
- Check that `/tools/khmer-calendar` for a vault account never shows an amount, and forwards when the toggle is on.

## Rollback

Redeploy the previous web build. Vault accounts then see the earlier notice with a link to the tracker. Nothing
is stored differently, so there is nothing to migrate back.

## Limits

- A full page load in each direction, because a content security policy belongs to a document.
- The protected calendar has no ads, and the roster view there shows no amounts, as on the ordinary calendar.
- Not tested on Safari or a physical phone.
