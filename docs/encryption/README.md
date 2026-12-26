# End-to-end encrypted expenses

An account can turn on an expense vault. The browser then encrypts amounts, notes, categories, dates and
budgets before they leave the device. ChlatWork stores ciphertext it cannot read.

**Status:** implemented and tested locally. Not deployed. Setup is off until `EXPENSE_VAULT_SETUP_ENABLED=true`.

| Document | Read it for |
| --- | --- |
| [architecture.md](architecture.md) | How the parts fit together, and which features changed |
| [threat-model.md](threat-model.md) | Who is kept out, and who is not |
| [key-management.md](key-management.md) | Keys, passkeys, passphrases, trusted devices and rotation |
| [unlock-experience.md](unlock-experience.md) | What users see: setup, unlocking, trusting a device, and how that release is rolled out and back |
| [recovery.md](recovery.md) | Lost passphrases and support answers |
| [calendar.md](calendar.md) | How vault owners see and edit amounts on the Khmer calendar without decrypting outside the tracker's origin |
| [migration.md](migration.md) | Moving existing readable expenses |
| [database-schema.md](database-schema.md) | Tables, constraints and triggers |
| [api-contract.md](api-contract.md) | Routes and errors |
| [testing.md](testing.md) | Running the tests, results and benchmarks |
| [deployment.md](deployment.md) | Release order, checks and rollback |
| [security-limitations.md](security-limitations.md) | Remaining risks |

## Major changes

| Change | Why, and the benefit | Cost or limit | Test |
| --- | --- | --- | --- |
| Records encrypted with AES-256-GCM | A database leak reveals no finances | Server reports and Telegram entry cannot work | `tests/vault-crypto.test.ts` |
| Separate passphrase, Argon2id | A stolen login decrypts nothing | About 0.1 to 0.5 s to unlock; forgotten secrets cannot be reset | `tests/vault-crypto.test.ts` |
| Revisions and sequence numbers | Detects lost updates, replays and rollbacks on a device that synced before | A new device cannot detect an old server copy | `tests/expense-vault.test.ts` |
| Database triggers | Older code cannot write readable finances for a vault account | SQL scripts must respect them | `expense-vault.integration.spec.ts` |
| Vault ID and remembered vault | A server cannot silently switch an account back to readable storage | A legitimate erase on one device asks for confirmation on the others | `tests/expense-vault.test.ts`, browser journeys |
| Turning encryption off | A user who no longer wants it keeps every entry instead of erasing | One request of at most 4 MB; the server reads the expenses again | `expense-vault.integration.spec.ts`, `tests/expense-vault.test.ts`, browser journeys |
| Verified migration | Readable rows go only after a decrypted comparison | Old backups still hold them | `expense-vault.integration.spec.ts` |
| Protected page | No ad or analytics code next to decrypted data | No ads for these users; a full page load on entry and exit | `tests/secure-document.test.ts`, browser journeys |
