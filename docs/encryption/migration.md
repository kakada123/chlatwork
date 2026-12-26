# Migrating existing expenses

Each user's data moves only when that user turns encryption on, from that user's browser. No script can do
it for them, because nobody else has the key.

```mermaid
stateDiagram-v2
  [*] --> NONE
  NONE --> MIGRATING: vault created, writes blocked
  MIGRATING --> MIGRATING: interrupted, unlock to resume
  MIGRATING --> NONE: cancelled, readable rows kept
  MIGRATING --> ACTIVE: verified, readable rows deleted
  ACTIVE --> NONE: erased by the user
```

1. The vault is created. From then on every readable expense write for the account is refused.
2. The browser reads the rows in pages and checks count and totals against the server's snapshot.
3. It encrypts in batches. Record IDs stay the same, so a retry cannot create duplicates.
4. It downloads everything again, decrypts it, and compares every row, the count, and the totals.
5. `commit` checks the snapshot digest and that each row has ciphertext, then deletes the readable rows in
   the same transaction that activates the vault.

Two devices may run the same migration. Once one commits, the server refuses the other's migration writes, so
later edits are not undone. If the vault was cancelled and created again, the older device cannot write or commit.

## Copies removed at commit

`expense_entries`, budget and raw input in `expense_profiles`, `telegram_bot_pending_expenses`,
`telegram_bot_conversation_states`, `telegram_budget_alert_states`, and voice and receipt results in
`ai_generations`.

## Copies that remain elsewhere

| Copy | Action needed |
| --- | --- |
| Database backups, point-in-time recovery, WAL, replicas | Expire under the provider's retention. Confirm that period, and do not extend it |
| Unvacuumed PostgreSQL pages | Cleared by autovacuum, but not securely overwritten |
| Telegram chat history | Only the user can delete it |
| AI provider retention, assistant answers (`CHLATWORK_ASSISTANT`), personal memories | Follow the provider policy. Not cleared automatically |
| PayBack calculator history | A separate feature that stays readable |

A restored backup from before a migration would bring readable rows back. After any restore, check for
accounts that had a vault.

## Turning encryption off

A user can go back to readable expenses from **Privacy and lock → More options → Turn off protection**. Nothing
is lost, and existing vaults are not changed by this feature.

1. The user confirms with the password, the passkey or the recovery key. That opens a session of its own.
2. The browser downloads every record again and decrypts it with that session.
3. It sends the entries in list order, the budget settings and the old pasted text to `POST /plaintext`.
4. The server checks that the vault has not changed since (`lastSeq`) and that the entries are exactly the ones
   it stores. It cannot check their content, because it cannot read the records.
5. In one transaction it deletes the vault, its keys and its records, and writes the readable rows.

Until step 5 succeeds the account stays encrypted and no readable copy exists on the server, so a failed or
interrupted attempt changes nothing and can simply be repeated. There is no half-finished state to resume.

| Limit | Detail |
| --- | --- |
| Size | Everything travels in one request of at most 4 MB (the browser refuses above 3.8 MB). That is roughly 15,000 to 25,000 entries. A larger vault cannot be turned off this way |
| Other devices | A device that still remembers the vault shows "Your protected expenses changed" once and asks the user to confirm |
| Copies | Ciphertext in backups stays until they expire. From now on the server, its backups and the Telegram bot can read the expenses again |
| Key change limit | Counts as a key change: 20 in 10 minutes per account |

The page that sent the request is trusted with the result, as it is with every decrypted entry. A hostile script
in the protected page could already read everything, so this adds no new exposure.

