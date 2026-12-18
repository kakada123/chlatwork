# Database schema

Migration: `database/updates/2026-12-18-add-expense-vault.sql`. It only adds objects and can be run twice.
Rollback: `database/rollbacks/2026-12-18-add-expense-vault.sql`. It refuses to run while any vault exists.

| Table | Contents |
| --- | --- |
| `expense_vaults` | One row per vault: random vault ID, status, key version, revision, last sequence number |
| `expense_vault_keys` | Wrapped data keys with KDF name, salt and parameters |
| `expense_vault_records` | Ciphertext, nonce, revision, versions, sequence number, tombstone flag |

## Rules enforced by the database

- `expense_vault_keys.credential_id` holds the public ID of a passkey and is empty for other kinds.
- Nonces are 12 bytes and unique per account and key version.
- A live record has ciphertext up to 32,784 bytes. A deleted one has none.
- Triggers on `expense_entries`, `expense_profiles` and `telegram_bot_pending_expenses` reject readable
  finances for an account that has a vault. This also stops an older API replica or a manual script.
- A trigger on `ai_generations` removes the text of voice and receipt jobs for an account that has a vault, in
  case a job finishes after encryption was turned on.
- Deleting a user deletes the vault.

## What stays readable

Account ID, vault ID, record ID, record type (`entry`, `profile`, `legacy-input`), number of records, size in 256-byte
steps, revisions, created and updated times, deletions, display currency, and the quick-add switch.

**Do not merge or swap user IDs with SQL for an account that has a vault.** The account ID is part of the
authenticated data, so its records would no longer decrypt.
