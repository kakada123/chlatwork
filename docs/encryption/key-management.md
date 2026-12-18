# Key management

| Key | Made from | Where it exists |
| --- | --- | --- |
| Data key (DEK) | 256 random bits from Web Crypto | Browser memory, as a non-extractable `CryptoKey` after unlock |
| Passphrase wrapping key | Argon2id over the passphrase and a 16-byte salt | Browser memory, briefly |
| Recovery wrapping key | HKDF-SHA256 over the 256-bit recovery key | Browser memory, briefly |
| Passkey wrapping key, optional | HKDF-SHA256 over 32 bytes from the passkey's WebAuthn PRF output | Browser memory, briefly |
| Device wrapping key | HKDF-SHA256 over a random cookie secret | Browser memory, briefly |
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

## Passkeys

A passkey lets Face ID, Touch ID or a device PIN open a locked vault. The browser sends the stored
salt to the authenticator, which returns 32 secret bytes only after verifying the user. Nothing secret is stored
by ChlatWork or in the browser's site data.

- It is an extra way in. The passphrase and recovery key always remain, and the passphrase is needed to add it.
- One passkey per vault. Apple Passwords syncs it between a user's Apple devices. Other devices use the passphrase.
- It belongs to the main domain, so it works on `chlatwork.com` and its product subdomains.
- It is not a login. The server stores its public ID and checks no signature.
- It needs the WebAuthn PRF extension. Unsupported browsers keep using the passphrase.

## Staying open between pages

After an unlock the vault stays open across reloads, page changes and new tabs in the same browser. It closes on
**Lock**, sign-out, or after the chosen time without activity in any tab (5 minutes to 7 days, 15 minutes by default).
Reopening needs two halves:

| Half | Where | Who can read it |
| --- | --- | --- |
| DEK wrapped by the device wrapping key | `localStorage` | Any script on this site, but never sent to the server |
| Random 32-byte device secret | HttpOnly cookie `chlatwork-expense-device` | The server, and only the protected tracker page |

- The server writes the secret into the page only when `Sec-Fetch-Dest` is `document`, so scripts on other pages cannot
  fetch or frame it. `Cross-Origin-Opener-Policy: same-origin` stops a page that opened the tracker from reading it.
- A browser that does not send that header still works, but asks for the passphrase or passkey after each reload.
- Locking deletes the wrapped DEK at once, for every tab. Replacing the encryption keys makes other browsers' copies useless.
- Changing the passphrase does **not** close browsers that are already open. Replace the encryption keys for that.

## Operations

| Operation | Data key | Passphrase wrap | Recovery wrap | Records |
| --- | --- | --- | --- | --- |
| Change passphrase | same | new | same, and any passkey stays | untouched |
| Add or remove a passkey | same | same | same | untouched |
| Recover with recovery key | same | new | same | untouched |
| New recovery key | same | same | new, old stops working | untouched |
| Replace encryption keys | new | new | new, and the passkey is removed | all re-encrypted |

Replacing keys keeps the old and new data keys until every record uses the new one. The server refuses to
drop a key version that a record still needs. If it is interrupted, the next unlock finishes it.

Changing a passphrase does not protect data an attacker already copied together with the old passphrase. If
a secret may have leaked, change the passphrase **and** replace the encryption keys.

## Memory

Locking drops every reference to keys and decrypted records, and byte arrays that held secrets are
overwritten. JavaScript cannot guarantee erasure: strings are immutable, and the engine or the operating
system may keep copies. Closing the tab is stronger than locking.
