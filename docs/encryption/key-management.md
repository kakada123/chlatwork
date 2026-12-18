# Key management

| Key | Made from | Where it exists |
| --- | --- | --- |
| Data key (DEK) | 256 random bits from Web Crypto | Browser memory, as a non-extractable `CryptoKey` after unlock |
| Passphrase wrapping key | Argon2id over the passphrase and a 16-byte salt | Browser memory, briefly |
| Recovery wrapping key | HKDF-SHA256 over the 256-bit recovery key | Browser memory, briefly |
| Wrapped DEKs | AES-256-GCM of the DEK under each wrapping key | Server |

The passphrase is separate from sign-in. Google and Telegram tokens are never used as key material, so a
recovered or stolen login does not decrypt anything. There is no administrator or master key.

## Passphrase derivation

Argon2id, 64 MiB, 3 iterations, 1 lane, through `libsodium-wrappers-sumo` (exact version pinned). Web Crypto
has no memory-hard function. It runs in a Web Worker, so the page stays responsive and ending the worker
releases the memory. Parameters and salt are stored with each wrap, so they can be raised later. The client
refuses parameters outside safe limits, which stops a hostile server from asking for a weak derivation. The
passphrase is normalized with NFKC because Khmer text can be typed as different but identical-looking bytes.

Passphrases need at least 12 characters and 6 distinct ones. That is a floor, not a promise of strength: a
guessable passphrase can be attacked offline by someone holding the wrapped key.

## Operations

| Operation | Data key | Passphrase wrap | Recovery wrap | Records |
| --- | --- | --- | --- | --- |
| Change passphrase | same | new | same | untouched |
| Recover with recovery key | same | new | same | untouched |
| New recovery key | same | same | new, old stops working | untouched |
| Replace encryption keys | new | new | new | all re-encrypted |

Replacing keys keeps the old and new data keys until every record uses the new one. The server refuses to
drop a key version that a record still needs. If it is interrupted, the next unlock finishes it.

Changing a passphrase does not protect data an attacker already copied together with the old passphrase. If
a secret may have leaked, change the passphrase **and** replace the encryption keys.

## Memory

Locking drops every reference to keys and decrypted records, and byte arrays that held secrets are
overwritten. JavaScript cannot guarantee erasure: strings are immutable, and the engine or the operating
system may keep copies. Closing the tab is stronger than locking.
