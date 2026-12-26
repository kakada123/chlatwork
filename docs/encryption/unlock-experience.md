# Unlocking without thinking about encryption

The vault and its cryptography are unchanged. This release changes what a user has to do and read. Nobody is asked
to understand a vault, AES or a passphrase; the interface says "private", "locked" and "password".

**Status:** implemented and tested locally. Not deployed. Setup stays off in production (`EXPENSE_VAULT_SETUP_ENABLED`).

## What the user does

| Moment | What happens |
| --- | --- |
| Sign in | Google or Telegram, once for every ChlatWork application ([single sign-on](../sso/README.md)) |
| Turn protection on | One tap for Face ID, Touch ID or the screen lock, then save the recovery key. No password. A device without passkeys asks for a password instead |
| Open the Expense Tracker, vault locked | One tap on **Unlock with Face ID or fingerprint**. Typing is under **Other ways to unlock** |
| Reload | The dashboard's outline, then the dashboard. No lock screen and no full-screen loading |
| Close and reopen the browser, switch tools | Opens in the background, for up to 7 days without activity |
| New device, or cleared browser data | The synced passkey, or the password or recovery key. Asked once; the device is then trusted unless the box is unticked |
| App lock (optional, off by default) | Settings → **App lock**: ask to unlock again after 5 to 60 minutes and whenever the tab is closed |
| Typed unlock on a device with Face ID | A banner offers **Unlock faster next time**. One tap adds the passkey, without typing anything again |
| Sign out, anywhere | Locked. The next sign-in has to unlock, also on a trusted device |

Signing in never unlocks anything, and the authentication server never receives a key: the passkey secret, the
password and the recovery key stay in the browser, as before. See [key-management.md](key-management.md).

## What changed in the code

| Change | Where |
| --- | --- |
| A vault may have a passkey and no passphrase; the recovery key stays mandatory | `assertKeySet` in `api/src/expenses/vault/expense-vault.service.ts`, `VaultService.prepareCreate` |
| Settings prove ownership with the passkey or the password | `VaultService`, `VaultSettingsDialog.vue` |
| One-tap passkey after a typed unlock | `VaultService.unlockOfferingPasskey`, banner in `app/pages/tools/expense-tracker.vue` |
| Trust this device | `deviceKeyStore`, `lockPreference`, `VaultTrustDevice.vue` |
| Sign-out locks a trusted device | `clearAuthCookies` in `server/utils/auth.ts`; a 401 locks an open tab in `useExpenseVault.ts` |
| Shorter setup and recovery-key step, plain wording in English and Khmer | `VaultSetupDialog.vue`, `VaultRecoveryKeyStep.vue`, `app/locales/*/tools.ts` |

No database change, no new environment variable, no new dependency. Existing vaults, wrapped keys and records are
read and written exactly as before.

## Compatibility

| Case | Behaviour |
| --- | --- |
| Vault created before this release | Opens with its passphrase, passkey or recovery key. Nothing is migrated |
| Browser that kept a vault open in `localStorage` | Asks to unlock once, unless it had been set to a day or more. Then the user chooses whether to trust it |
| New web app with an older API | Password setup works. Passkey-only setup is refused with HTTP 400 and the dialog offers a password |
| Older web app with the new API | Works. The older app shows a password field that a passkey-only vault cannot use; the passkey button and recovery key still work |

## Release order

1. API. The only change is that `POST /expenses/vault` and `PUT /expenses/vault/keys` accept a key set without a
   passphrase wrap.
2. Web.
3. On staging, with setup enabled there, run the checks below on a real iPhone (Safari), an Android phone
   (Chrome) and a desktop browser. **Safari and real Face ID have not been tested.**
4. Production setup stays off until the owner decides otherwise.

## Check after release

- Setup on a phone asks for Face ID or a fingerprint and never for a password.
- A reload keeps the tracker open. A new tab asks for one tap, unless the device is trusted.
- After signing out and in again, the tracker is locked on a trusted device too.
- An account with an older vault still opens with its password.

## Rollback

| Problem | Action | Effect |
| --- | --- | --- |
| The new screens misbehave | Redeploy the previous web build | Vaults keep working. A passkey-only vault still opens by passkey or recovery key in the older screens |
| Passkey-only setup causes trouble | Redeploy the previous API | New passkey-only vaults are refused. Existing ones still open and sync, but cannot change their keys (new recovery key, add a password, replace keys) until the API is restored |
| A device should stop staying open | The user unticks **Trust this device**, or signs out | The kept keys are deleted |

Do not roll the API back while passkey-only vaults exist unless the key changes above can wait. No rollback
deletes data.

## Not done

- No short PIN. Messenger can accept a 6-digit PIN because hardware on its servers limits the number of guesses.
  Here the wrapped key is protected by the secret alone, so anyone holding a copy of the database could try all
  million PINs in minutes. The passkey gives the same one-tap feel without that weakness.
- A trusted device still asks again after 7 days without use, and after every sign-out.
- One passkey per vault. A second ecosystem (for example an Android phone next to a MacBook) uses the password or
  the recovery key plus **Trust this device**. Several passkeys per vault need a schema change.
- No test on Safari, Firefox, a physical phone or the Telegram in-app browser.
