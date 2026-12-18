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
