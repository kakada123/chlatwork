# Security limitations and open risks

## Limits of encryption on a website

- **ChlatWork serves the code.** Someone who controls deployment could serve a page that steals a passphrase. A
  content security policy does not prevent this. A signed app or extension, released separately from the server,
  would reduce the risk. It is not built.
- **JavaScript memory cannot be reliably erased.** See [key-management.md](key-management.md).
- **The device must be trusted.** Malware and browser extensions can read what the user reads.

## Accepted behaviour

| Item | Detail |
| --- | --- |
| Visible metadata | Record counts, sizes in 256-byte steps, times, deletions, currency |
| Withheld or old data | A device that synced before notices an older server copy. A new device does not |
| Stolen session | Cannot decrypt, but can delete the vault |
| Turning encryption off | The website asks for a way to unlock first, and only someone who can unlock gets the real entries out. The server cannot check content, so a stolen session could replace the vault with invented entries; that destroys data, as deleting the vault already could, and reveals nothing. The larger request limit on that one route applies before sign-in is checked |
| Old backup with old keys | An old passphrase or recovery key still opens backups made before the keys were replaced |
| Guest entries | Entries typed before signing in wait in `sessionStorage` as readable text until imported |
| Passkey | Anyone who can pass Face ID, Touch ID or the device PIN can open the vault. A script on any `chlatwork.com` subdomain could ask for it, but the user must approve and the script still needs the signed-in account's data |
| No passphrase | A vault set up with a passkey depends on the passkey provider (Apple, Google, a password manager) and on the recovery key. Losing both loses the data |
| Unconfirmed recovery key | Setup accepts a download, a copy or a tick as proof that the key was saved. It no longer checks that the copy is correct |
| Passkey offer | For up to five minutes after a typed unlock the page holds an exportable copy of the data key, so that adding a passkey needs one tap. Code running in the protected page could export it; such code could already read every decrypted entry |
| Trusted by default | A device stays open after its first unlock unless the user turns on the app lock or unticks **Trust this device**. On a shared computer that leaves the expenses readable to the next person until sign-out |
| Vault kept open | Anyone who can use the unlocked browser profile can open the expenses until the lock time passes. A copy of the profile's files holds both halves and does not expire by itself. The server could combine its half with the other only by serving hostile code |
| Remembered vault | `localStorage` keeps the account ID, vault ID and key version after sign-out. Clearing site data removes the check |
| Deletions | Tombstones are not authenticated, so a server can claim that a record was deleted |
| Telegram assistant | Money messages are recognised by words, so some may still reach the AI provider. Setup says bot chats are not encrypted |
| Plaintext outside the vault | Telegram history, AI provider logs, assistant answers, PayBack history, older backups |
| Rate limits | Counted per API process, so several replicas allow more |
| Trusted Types | Enforced in Chromium browsers. Others ignore the rule but still apply the rest of the policy |
| WebAssembly | Argon2id needs `'wasm-unsafe-eval'`. This allows WebAssembly, not JavaScript `eval` |
| Inline styles | Allowed, because the interface uses them. Style injection cannot run code |

## Independent review, 18 December 2026

A separate AI review pass read the code and reported nine findings. It was not an external audit. All nine were fixed:

| Severity | Finding | Fix |
| --- | --- | --- |
| High | A server claiming "no vault" made the app save readable entries | Remembered vault; the user must confirm |
| High | Writes for an erased vault could corrupt or lock out the new one | Vault ID in keys, records and every write |
| High | A second device finishing a migration late could undo newer entries | `migrating` flag checked under the account lock |
| Medium | A forged migration status could replace real records | Remembered vault |
| Medium | Rollback went unnoticed if old keys were restored too | Remembered key version and sequence number |
| Medium | Free-text money messages reached the AI assistant | Refused, and disclosed in setup |
| Low | A late AI job could store a transcript | Database trigger |
| Low | Decrypted data could return after a lock or sign-out | Late loads are ignored; the page clears |
| Low | Scripts injected into page content would have received the nonce | Page content never gets it |

## Open before release

1. **Dependency advisories.** `npm audit --omit=dev` reports 8 critical and 18 high for the web app, and 1
   critical and 8 high for the API (18 December 2026). All were present before this work, and neither new package
   is listed. Many affect development tools only. Review first the ones that run in production: `nuxt`,
   `@vue/server-renderer`, `vue-i18n`, `seroval`, `devalue`, `dompurify`, `proxy-addr`, `@nestjs/platform-express`.
2. **No real-device or Safari test.** See [testing.md](testing.md).
3. **Backup retention is unknown.** It depends on the database provider's settings.
4. **No continuous integration** runs these tests automatically.
5. **No external cryptography audit** has been done.
