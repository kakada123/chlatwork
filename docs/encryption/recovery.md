# Recovery

The recovery key is 256 random bits with a 24-bit checksum, shown as 14 groups of 4 characters. It uses
Crockford base32, which leaves out letters that look alike. It is made on the device, shown once, and never
uploaded. Setup uploads nothing until the user has downloaded the key, copied it, or ticked "I wrote it down".
Earlier versions asked the user to type back two groups; that was removed to shorten setup, so a user can now
finish without a working copy. The key can be replaced at any time while the vault can still be opened.

```mermaid
flowchart TD
  F[Lost the passkey or forgot the passphrase] --> K{Recovery key available?}
  K -- yes --> U[Unwrap the data key on this device]
  U --> N[Optionally choose a new passphrase]
  N --> W[Upload a new passphrase wrap if one was chosen]
  K -- no --> E[Nobody can decrypt, including ChlatWork]
  E --> S[Erase encrypted data and start again]
```

| Situation | Result |
| --- | --- |
| Lost passphrase, has recovery key | Unlock with the key, and set a new passphrase on the same screen |
| Lost recovery key, can still unlock | Settings → Get a new recovery key |
| Lost every way in | Data is unrecoverable. The user can erase it by typing `ERASE` |
| Deleted or lost passkey, vault has a passphrase | Use the passphrase or recovery key, then remove the passkey in settings and add a new one |
| Deleted or lost passkey, vault has no passphrase | Unlock with the recovery key, then Settings → **Set up Face ID or fingerprint again** and confirm with the recovery key. The old passkey stops opening the vault |
| New phone or laptop | The synced passkey opens it. Without one, use the passphrase or recovery key and tick **Trust this device** |
| Lost access to Google or Telegram | Normal account recovery, then the passphrase. Account recovery alone decrypts nothing |
| Someone saw the recovery key | Replace encryption keys, then change the passphrase |

## Answering support requests

Support cannot reset a passphrase, and must never ask for a passphrase or recovery key. An old recovery key
still opens an **old backup** made before it was replaced, until the encryption keys are replaced too.
