# Testing

## Automated

| Command | What it covers |
| --- | --- |
| `npm test` | Website rules and routes: `tests/sso.test.ts`, `tests/social-auth.test.ts`, domain tests |
| `node api/node_modules/jest/bin/jest.js --config api/jest.config.cjs --runInBand src/auth` | API units: sessions, token checks, the provider, device names |
| `npm run test:sso:db` | The real API on a throwaway PostgreSQL |

`npm run test:sso:db` needs a local PostgreSQL install (Postgres.app, or set `PG_BIN`). It:

1. Builds a database without this change, holding one existing user and sign-in.
2. Applies the SQL update twice and confirms the existing sign-in is untouched.
3. Confirms the result matches the Prisma schema exactly.
4. Runs the rollback twice, then the update again.
5. Runs `sso.integration.spec.ts`: the full code flow, replay, wrong verifier, wrong application,
   sign-out across applications, device revocation, and sign-ins from before the update.

It reads no env file and contacts no other host. Without the database, the integration spec is skipped.

## Results, 26 December 2026

| Suite | Result |
| --- | --- |
| Website (`npm test`) | 1000 of 1002 pass. The 2 failures also fail on `main` and are unrelated (a Creator proxy test and a tool-detail header test) |
| API (Jest) | 1922 pass. 1 suite fails to load, also on `main` (`telegram-bot-schema.spec.ts`) |
| `npm run test:sso:db` | 9 of 9 pass |
| Manual, local servers | Sign-in page on the sign-in host; silent sign-in on a second and third host; host-only HttpOnly cookies; one sign-out ending all three; forged callback refused; devices list |

Not tested: a real Google or Telegram sign-in on the sign-in host, real DNS, and Safari. Those need the
deployed hosts. The local runs stand in for a finished provider sign-in by creating the session directly.

## Trying it locally

Terminal 1, the API and database:

```sh
node scripts/sso-stack.mjs serve
```

Terminal 2, the website on three hosts. `*.localhost` resolves to this machine in current browsers:

```sh
NUXT_AUTH_API_BASE_URL=http://127.0.0.1:3312 \
NUXT_PUBLIC_DOMAINS_MAIN_ORIGIN=http://localhost:3317 \
NUXT_PUBLIC_DOMAINS_AUTH_ORIGIN=http://auth.localhost:3317 \
NUXT_PUBLIC_DOMAINS_PRODUCT_ORIGINS='{"expense":"http://expense.localhost:3317"}' \
NUXT_PUBLIC_DOMAINS_ENABLED_PRODUCTS=expense \
npx nuxt dev --port 3317 --dotenv .env.example
```

Google and Telegram cannot complete with dummy client IDs. To act as a signed-in person, copy
`accessToken` from `.tmp/sso-serve/user.json` into a cookie named `chlatwork_access_token` on
`auth.localhost`, then open `http://expense.localhost:3317/account`.

The hint cookie cannot be set on `localhost`, so silent sign-in on a plain page view is exercised by the
automated tests and by sending the cookie by hand.
