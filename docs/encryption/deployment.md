# Deployment

Nothing here has been run against production. Each step needs the owner's approval.

## Before release

1. Apply `database/updates/2026-12-18-add-expense-vault.sql`, then `2026-12-18-expense-vault-passkey.sql`, to staging and run the journeys in [testing.md](testing.md).
2. Review the known dependency advisories in [security-limitations.md](security-limitations.md).
3. Confirm how long backups and point-in-time recovery keep data, and who can restore them.
4. Publish the updated privacy policy with the web release.

## Order

```mermaid
flowchart LR
  A[SQL, additive] --> B[API, setup off] --> C[Web] --> D[Internal accounts] --> E[Setup on for everyone]
```

The web app refuses to open signed-in expenses if the API has no vault endpoint. **Deploy the API before the
web app**, or signed-in users will see an error on the tracker.

`EXPENSE_VAULT_SETUP_ENABLED` applies to all accounts. For an internal trial, use a staging environment.

The API reads a column from the passkey update on **every** vault request. Deploying it before that SQL locks every
vault owner out until the SQL runs. Never edit an update that has already been applied; add a new file.

The simpler unlock flow (passkey-first setup, trusted devices) needs no SQL. It relaxes one API rule, so it has
its own order and rollback in [unlock-experience.md](unlock-experience.md).

## Check after release

- An account without a vault can still add, edit and delete expenses, and Telegram entry still works.
- The response for `/tools/expense-tracker?vault=unlock` has `Content-Security-Policy` and
  `Cache-Control: no-store`, and loads no third-party script.
- No CDN or proxy rule caches or rewrites that page, or injects scripts into it.
- `expense_entries` has no rows for an account whose vault is `ACTIVE`.

## Rollback

- **Setup problem:** set `EXPENSE_VAULT_SETUP_ENABLED=false`. Existing vaults keep working.
- **Web or API problem:** once any vault exists, do not go back to an older version. The old web app cannot open
  vaults. The database still refuses readable writes, so data is safe but unavailable. Fix forward.
- **Database:** the rollback SQL refuses to run while a vault exists, because dropping the tables would destroy
  data nobody can restore.

## Protecting the served code

Whoever controls deployment can change the code that handles passphrases. Require review for changes under
`app/lib/encryption`, `app/lib/secure-document.ts` and `server/plugins`, use multi-factor login on hosting and
source control, limit who can deploy, and build from the lock file with `npm ci`.
