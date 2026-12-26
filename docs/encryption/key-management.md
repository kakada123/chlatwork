# Key management

| Key | Made from | Where it exists |
| --- | --- | --- |
| Data key (DEK) | 256 random bits from Web Crypto | Browser memory, as a non-extractable `CryptoKey` after unlock |
| Passphrase wrapping key | Argon2id over the passphrase and a 16-byte salt | Browser memory, briefly |
| Recovery wrapping key | HKDF-SHA256 over the 256-bit recovery key | Browser memory, briefly |
| Passkey wrapping key, optional | HKDF-SHA256 over 32 bytes from the passkey's WebAuthn PRF output | Browser memory, briefly |
| Device wrapping key | HKDF-SHA256 over a random cookie secret | Browser memory, briefly |
| Wrapped DEKs | AES-256-GCM of the DEK under each wrapping key | Server |

A vault always has a recovery wrap, plus a passkey wrap, a passphrase wrap, or both. The interface calls the
passphrase a "password"; this document keeps the precise word.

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

- Setup offers it first, and a vault can be created with a passkey and no passphrase. The recovery key always
  remains. A passphrase can be added later, or chosen at setup on a device without passkeys.
- A vault whose only daily way in is the passkey cannot remove it. The API and the client both refuse.
- After an unlock by passphrase or recovery key, a device that supports passkeys offers to add one with a single
  tap. For that the page keeps an exportable copy of the data key in memory until the user answers, the vault
  locks, or five minutes pass. The open session itself only ever holds non-extractable keys.
- One passkey per vault. Apple Passwords and Google Password Manager sync it between a user's devices. A device
  outside that ecosystem uses the passphrase or the recovery key, and can then be trusted (below).
- It belongs to the main domain, so it works on `chlatwork.com` and its product subdomains.
- It is not a login. The server stores its public ID and checks no signature.
- It needs the WebAuthn PRF extension. Unsupported browsers use a passphrase.

## Staying open between pages

Encryption and the app lock are separate. Encryption is always on. The app lock is optional and off by default:
after the first unlock a device reopens the expenses in the background, with no prompt, and the page shows the
outline of the dashboard while it does. **App lock** in settings is the same switch as **Trust this device** on the
lock screen, seen from the other side, because a lock that means anything has to drop the keys the device kept.

| Device | Wrapped DEK kept in | Stays open | Closes after no activity for |
| --- | --- | --- | --- |
| Trusted, app lock off (default) | `localStorage` | Across tabs and after the browser closes | 1 or 7 days, 7 by default |
| App lock on | `sessionStorage` | In this tab, across reloads | 5 to 60 minutes, 15 by default |

The choice is remembered per browser. The vault also closes on **Lock** and on sign-out, and a new device or a
browser whose site data was cleared has nothing to reopen, so it asks for the passkey, password or recovery key.
Reopening needs two halves:

| Half | Where | Who can read it |
| --- | --- | --- |
| DEK wrapped by the device wrapping key | `sessionStorage` or `localStorage` | Any script on this site, but never sent to the server |
| Random 32-byte device secret | HttpOnly cookie `chlatwork-expense-device` | The server, and only the protected tracker page |

- The server writes the secret into the page only when `Sec-Fetch-Dest` is `document`, so scripts on other pages cannot
  fetch or frame it. `Cross-Origin-Opener-Policy: same-origin` stops a page that opened the tracker from reading it.
- A browser that does not send that header still works, but asks for the passphrase or passkey after each reload.
- Every sign-out deletes the cookie (`clearAuthCookies`), including a session that ended in another ChlatWork
  application or was revoked from the device list. The next sign-in gets a new secret, so the kept keys cannot be
  opened and the vault asks to be unlocked. An open tab also locks as soon as the API answers 401.
- Locking deletes the wrapped DEK at once, for every tab. Replacing the encryption keys makes other browsers' copies useless.
- Changing the passphrase does **not** close browsers that are already open. Replace the encryption keys for that.

## Operations

Each change asks for proof first: the passphrase, or one tap on the passkey.

| Operation | Data key | Passphrase wrap | Recovery wrap | Records |
| --- | --- | --- | --- | --- |
| Add or change the passphrase | same | new | same, and any passkey stays | untouched |
| Add or remove a passkey | same | same | same | untouched |
| Unlock with recovery key | same | same, or new if the user sets one | same | untouched |
| New recovery key | same | same | new, old stops working | untouched |
| Replace encryption keys | new | see below | new | all re-encrypted |

Replacing the keys keeps only the way in that proved ownership: the passphrase wrap is renewed and the passkey
removed, or the passkey wrap is renewed and the passphrase removed. The other one has to be set up again.

Replacing keys keeps the old and new data keys until every record uses the new one. The server refuses to
drop a key version that a record still needs. If it is interrupted, the next unlock finishes it.

Changing a passphrase does not protect data an attacker already copied together with the old passphrase. If
a secret may have leaked, change the passphrase **and** replace the encryption keys.

## Memory

Locking drops every reference to keys and decrypted records, and byte arrays that held secrets are
overwritten. JavaScript cannot guarantee erasure: strings are immutable, and the engine or the operating
system may keep copies. Closing the tab is stronger than locking.
