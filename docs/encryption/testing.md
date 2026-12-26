# Testing

Every setting below is a dummy created by the scripts. They need PostgreSQL 17 installed (`PG_BIN` can name its
folder) and Playwright's Chromium. Temporary files go to `.tmp/`.

## Commands

Crypto, sync, migration and page rules:

```bash
node --test --experimental-strip-types tests/vault-crypto.test.ts tests/expense-vault.test.ts tests/secure-document.test.ts
```

API against a real, throwaway PostgreSQL, including a dump scan and the rollback script:

```bash
npm run test:expense-vault:db
```

Browser journeys need a production build:

```bash
CHLATWORK_NUXT_BUILD_DIR="$PWD/.tmp/e2ee/nuxt" CHLATWORK_NITRO_OUTPUT_DIR="$PWD/.tmp/e2ee/output" npx nuxt build --preset node-server --dotenv .env.example
```

and the disposable API, left running in a second terminal:

```bash
node scripts/expense-vault-stack.mjs serve
```

Then:

```bash
npm run test:expense-vault:e2e
```

Benchmark, with nothing else busy:

```bash
node tests/e2e/expense-vault.bench.mjs
```

## What is covered

| Area | Where |
| --- | --- |
| Round trip, wrong secrets, tampered data and AAD, nonces, versions, rotation | `tests/vault-crypto.test.ts` |
| Offline retries, conflicts, rollback, replaced vaults, two devices migrating, migration failures, local summaries | `tests/expense-vault.test.ts` |
| Ownership between users, limits, replay, migration commit, database dump before and after, rollback SQL | `api/src/expenses/vault/expense-vault.integration.spec.ts` |
| Telegram refusal without reading data or calling AI | `api/src/telegram-bot/telegram-encrypted-expenses.spec.ts` |
| Setup with a password and with a passkey alone, the one-tap passkey offer, trusted and untrusted devices, sign-out with a trusted device, migration, two devices, edit, delete, lock, recovery, staying open across reloads and pages, attempts to read the device secret, rotation, sign-out, auto-lock, a vanished vault, turning protection off, traffic and storage scan | `tests/e2e/expense-vault.e2e.mjs`, desktop and Pixel 7 emulation |
| The protected calendar: page rules, reading and writing through the vault, locking, forwarding from the ordinary calendar | `tests/secure-document.test.ts`, `tests/calendar-finance.test.ts`, and the passkey journey in the browser script |

## Benchmark, 18 December 2026

Chromium 141 on a 10-core Mac with other programs open. The network is replaced by memory. Medians of 5 runs for
unlocking and 3 for the rest.

| Work | Full speed | CPU slowed 4× |
| --- | --- | --- |
| Argon2id, once per unlock | 114 ms | 501 ms |
| Decrypt 1,000 entries at unlock | 12 ms | 43 ms |
| Decrypt 5,000 entries at unlock | 58 ms | 215 ms |
| Migrate and verify 1,000 entries | 45 ms | 185 ms |
| Migrate and verify 5,000 entries | 353 ms | 1,485 ms |
| Sync with no changes | under 1 ms | 1 ms |

The slowdown does not cover AES work that the browser runs on other threads. **No physical phone was tested**, and
neither were Safari or Firefox. The passkey was tested with Chromium's virtual authenticator, **not real Face ID**. Test a low-memory Android phone and an iPhone before enabling setup for everyone.

The browser journeys use almost the whole limit of 60 requests a minute on one route, so they pause twice for a
minute and take about four minutes in all. Wait a minute before running them again, or the API answers 429 and
the journeys fail.
