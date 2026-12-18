# Architecture

## What changed and why

Expense Tracker used to store amounts, notes, categories, dates and budgets as readable rows. Anyone with
database, backup or server access could read them. An account can now turn on an **expense vault**: the
browser encrypts every record before sending it, and the server stores and orders ciphertext only.

Encryption is opt-in per account. Accounts without a vault behave as before.

```mermaid
flowchart LR
  subgraph Browser["User's browser (protected tracker page)"]
    UI[Dashboard] --> Store[EncryptedExpenseStore]
    Store --> Sync[EncryptedSyncService]
    Sync --> Crypto[AES-256-GCM, Web Crypto]
    Session[VaultSession: keys in memory] --> Crypto
    Worker[Argon2id in a Web Worker] --> Session
    Sync --> Cache[(IndexedDB: ciphertext only)]
  end
  Sync -- ciphertext and metadata --> Nuxt[Nuxt proxy]
  Nuxt --> API[NestJS vault API]
  API --> DB[(PostgreSQL: ciphertext, wrapped keys)]
```

## Modules

| Path | Responsibility |
| --- | --- |
| `app/lib/encryption/crypto/` | Primitives, key derivation, key wrapping, recovery key. No Expense Tracker knowledge. |
| `app/lib/encryption/vault/` | Create, unlock, change keys, hold the session, auto-lock. |
| `app/lib/encryption/synchronization/` | Incremental sync, conflict and rollback detection, ciphertext cache. |
| `app/lib/expense-vault/` | Expense payloads, local summaries, the store, migration. |
| `app/composables/useExpenseVault.ts` | Browser lifecycle: status, unlock, lock, migration, rotation. |
| `app/components/expense-vault/` | Setup, unlock, recovery and settings screens. |
| `app/lib/secure-document.ts`, `server/plugins/secure-document.ts` | The protected page. |
| `api/src/expenses/vault/` | Ciphertext storage, ordering, validation and ownership. |

Another ChlatWork product can reuse `app/lib/encryption` with its own namespace and transport.

## Encrypting a record

```mermaid
sequenceDiagram
  participant D as Dashboard
  participant S as Sync service
  participant A as API
  D->>S: save entry (plaintext, in memory)
  S->>S: JSON, pad to 256-byte blocks
  S->>S: AES-256-GCM, new 96-bit nonce, AAD
  S->>A: id, type, revision, key version, nonce, ciphertext
  A->>A: check owner, size, versions, revision = stored + 1
  A-->>S: new sequence number
```

The additional authenticated data is the JSON array
`["chlatwork.vault.record", encryptionVersion, namespace, ownerId, vaultId, recordType, recordId, keyVersion, revision]`.
Changing any of these, or moving ciphertext to another record, account or vault, makes decryption fail.

## Unlocking

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant A as API
  B->>A: GET vault (wrapped keys, KDF parameters)
  U->>B: passphrase
  B->>B: Argon2id in a worker gives the wrapping key
  B->>B: unwrap the data key (non-extractable)
  B->>B: decrypt cached ciphertext
  B->>A: GET records since the last cursor
  B->>B: decrypt only changed records
```

## Synchronization

```mermaid
flowchart TD
  P[Pull records after cursor] --> R{Server sequence behind ours?}
  R -- yes --> X[ROLLBACK: stop and ask the user]
  R -- no --> K{Unknown key version?}
  K -- yes --> L[KEYS_CHANGED: lock, unlock again]
  K -- no --> D[Decrypt changed records, store ciphertext in IndexedDB]
  W[Local change] --> S[Send base revision + 1]
  S --> C{Revision accepted?}
  C -- yes --> D
  C -- 409 --> P
```

A retry with the same bytes is accepted and changes nothing. A different write on an old revision gets 409.
Deletes remain as tombstones without ciphertext, so other devices learn about them.

## Vault identity and the remembered vault

The device that creates a vault gives it a random ID. Keys and records authenticate it, and every write names
it, so a tab or a suspended device that still holds an erased vault cannot write into the one that replaced it.

After a successful unlock, the browser stores the vault ID and key version in `localStorage`. These are not
secret. If the server later says there is no vault, shows a different one, asks to migrate again, or offers an
older key, the tracker stops and asks the user. Otherwise a server could claim "no vault" and receive new
entries as readable text. The note stays after sign-out, so the check still works at the next sign-in.

## The protected page

A content security policy belongs to a document, not to a route. Vault owners therefore get the tracker as
a separate document with a nonce-based policy, Trusted Types, and no ads, analytics or other third-party
script. Entering and leaving it is always a full page load, which also discards decrypted memory. The vault
can be unlocked only there. The account page shows no amounts, and the quick-add button elsewhere opens the
tracker.

## Features that needed readable data

| Feature | With a vault |
| --- | --- |
| Summaries, charts, search, date ranges | Calculated in the browser |
| Telegram: add, edit, recent, today, questions | Refused, with a link to the tracker |
| Telegram daily and weekly summaries | A reminder without amounts |
| Telegram budget alerts | Not sent |
| Telegram assistant | Refuses messages that are clearly about money. Other chat still reaches the AI provider |
| AI voice and receipt entry through Telegram | Refused before the file is downloaded |
| Account page summary | States that expenses are encrypted |
