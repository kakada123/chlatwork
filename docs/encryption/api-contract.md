# API contract

All routes need a signed-in user and act only on that user's vault. The browser calls `/api/expenses/vault…`
on Nuxt, which forwards to `/expenses/vault…` on the API with `Cache-Control: no-store`. Unknown properties
are rejected. The JSON body limit is 100 KB, except for `POST /plaintext`, which accepts 4 MB.

| Route | Body or query | Result |
| --- | --- | --- |
| `GET /` | | `{status:"NONE", setupEnabled}` or `{vaultId, status, keyVersion, revision, keys}` |
| `POST /` | `{vaultId, keys}` two wraps | Creates a `MIGRATING` vault. 403 while setup is switched off |
| `PUT /keys` | `{vaultId, expectedRevision, keyVersion, keys}` | Replaces wraps, or adds key version + 1. `PASSKEY` wraps carry a `credentialId` and must cover every live version or none |
| `POST /keys/retire` | `{vaultId, expectedRevision}` | Drops old wraps. 409 while a record uses them |
| `GET /records` | `?since=` | `{records, cursor, hasMore, lastSeq, vaultId}` |
| `POST /records` | `{vaultId, migrating, upserts, deletes}`, up to 100 each | `{previousSeq, lastSeq}` |
| `GET /legacy` | `?after=` | The owner's readable rows, only while `MIGRATING` |
| `POST /commit` | `{vaultId, legacyDigest}` | Verifies, deletes readable rows, sets `ACTIVE` |
| `DELETE /` | `{vaultId, action}` | `CANCEL_MIGRATION` or `ERASE_ENCRYPTED_DATA` |
| `POST /plaintext` | `{vaultId, lastSeq, profile, entries}` | Turns encryption off. Replaces an `ACTIVE` vault with the readable entries the browser decrypted, in one transaction. 409 unless `lastSeq` is current and `entries` holds exactly the stored entry IDs |

A `vaultId` that is not the current vault gets 409. `migrating` must match the vault's status, so a device still
replaying a migration cannot change records after another device finished it.

## Encrypted record

```json
{
  "id": "uuid", "recordType": "entry", "revision": 1,
  "encryptionVersion": 1, "keyVersion": 1, "algorithm": "AES-256-GCM",
  "nonce": "base64, 12 bytes", "ciphertext": "base64, includes the 16-byte tag"
}
```

## Errors

| Status | Meaning |
| --- | --- |
| 400 | Malformed, oversized, unsupported version, or a full vault (50,000 records) |
| 401 | Not signed in |
| 403 | Setup is switched off |
| 409 | Stale revision, replaced vault, changed keys, unfinished migration, or a readable write to a vault account |
| 429 | 300 requests a minute, or 20 key changes in 10 minutes, per account and API process |

The existing readable expense routes answer 409 with code `EXPENSE_VAULT_ACTIVE` for vault accounts.
