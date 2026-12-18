# Recovery

The recovery key is 256 random bits with a 24-bit checksum, shown as 14 groups of 4 characters. It uses
Crockford base32, which leaves out letters that look alike. It is made on the device, shown once, and never
uploaded. Setup uploads nothing until the user has typed back two randomly chosen groups.

```mermaid
flowchart TD
  F[Forgot passphrase] --> K{Recovery key available?}
  K -- yes --> U[Unwrap the data key on this device]
  U --> N[Choose a new passphrase]
  N --> W[Upload a new passphrase wrap]
  K -- no --> E[Nobody can decrypt, including ChlatWork]
  E --> S[Erase encrypted data and start again]
```

| Situation | Result |
| --- | --- |
| Lost passphrase, has recovery key | Recover and choose a new passphrase |
| Lost recovery key, has passphrase | Settings → Get a new recovery key |
| Lost both | Data is unrecoverable. The user can erase it by typing `ERASE` |
| Deleted or lost passkey | Use the passphrase or recovery key, then remove it in settings and add a new one |
| Lost access to Google or Telegram | Normal account recovery, then the passphrase. Account recovery alone decrypts nothing |
| Someone saw the recovery key | Replace encryption keys, then change the passphrase |

## Answering support requests

Support cannot reset a passphrase, and must never ask for a passphrase or recovery key. An old recovery key
still opens an **old backup** made before it was replaced, until the encryption keys are replaced too.
