# Deployment

Nothing here has been done yet. Single sign-on stays off until step 6, and each earlier step is safe to
leave in place on its own.

## Settings

| Where | Setting | Value | Secret |
| --- | --- | --- | --- |
| API (Railway) | `SSO_ISSUER` | `https://auth.chlatwork.com` | No |
| API (Railway) | `SSO_CLIENT_ORIGINS` | Exact origins of the apps, comma-separated | No |
| API (Railway) | `SSO_SIGNING_PRIVATE_JWK` | Output of `node scripts/generate-sso-signing-key.mjs` | **Yes** |
| API (Railway) | `FRONTEND_ADDITIONAL_ORIGINS` | Add `https://auth.chlatwork.com` to the existing list | No |
| Website (Vercel) | `NUXT_PUBLIC_DOMAINS_AUTH_ORIGIN` | `https://auth.chlatwork.com` | No |
| Website (Vercel) | `NUXT_SSO_HINT_COOKIE_DOMAIN` | `chlatwork.com` (optional) | No |

Rules the API enforces at startup, so a mistake stops the deploy instead of breaking sign-in later:

- `SSO_CLIENT_ORIGINS` needs `SSO_ISSUER`, and the issuer must not be in the list.
- Origins are exact: `https://`, no path, no trailing slash, no wildcard.
- With `SSO_ISSUER` set, `SSO_SIGNING_PRIVATE_JWK` must be a private EC P-256 key.

`SSO_CLIENT_ORIGINS` for today's hosts. Include only hosts that are live in
`NUXT_PUBLIC_DOMAINS_ENABLED_PRODUCTS`, plus the main site:

```text
https://chlatwork.com,https://expense.chlatwork.com,https://creator.chlatwork.com,https://link.chlatwork.com,https://moment.chlatwork.com,https://draw.chlatwork.com,https://games.chlatwork.com
```

A website host that is live but missing from this list cannot sign in: the sign-in host answers "This
application is not registered for ChlatWork sign-in".

## DNS

| Type | Name | Target | Proxy |
| --- | --- | --- | --- |
| CNAME | `auth` | The CNAME target Vercel shows for the project (usually `cname.vercel-dns.com`) | DNS only |

1. In Vercel → Project → Domains, add `auth.chlatwork.com` to the **same project** as the main site.
2. Create the record at the DNS provider. Keep it "DNS only" (grey cloud), as for the product hosts.
3. Wait for Vercel to verify the domain and issue the certificate. `https://auth.chlatwork.com` then
   answers "This hostname is not configured" until step 6. That is expected.

## Provider consoles

The sign-in host is the only place provider buttons appear once single sign-on is on.

**Google Cloud → the existing Web client**

- Authorized JavaScript origins: add `https://auth.chlatwork.com`.
- Keep every existing origin. They are still used by the Mini App account-link flow and by rollback.

**BotFather → existing bot → Login Widget → Allowed URLs**

- Add the origin `https://auth.chlatwork.com`.
- Add the callback `https://auth.chlatwork.com/api/auth/telegram/callback`.
- Keep the existing entries.

## Release order

| Step | Action | Effect when done |
| --- | --- | --- |
| 1 | Run `database/updates/2026-12-26-add-auth-sessions-and-sso.sql` | None. Additive; existing sign-ins untouched |
| 2 | Deploy the API | New sign-ins get a session and appear in "Your devices". SSO endpoints answer 404 |
| 3 | Deploy the website | "Your devices" appears in Account → Settings. Sign-in unchanged |
| 4 | DNS and Vercel domain for `auth.chlatwork.com` | None |
| 5 | Provider consoles; API settings; restart the API | SSO endpoints answer. Nothing uses them yet |
| 6 | Set `NUXT_PUBLIC_DOMAINS_AUTH_ORIGIN` (and the hint domain); redeploy the website | Single sign-on is on |

The update must be applied **before** step 2: the new API reads `refresh_tokens.session_id` on every refresh.
An older API works with the updated database, and an older website works with the new API.

At step 6 nobody is signed out. A browser already signed in on `chlatwork.com` keeps that sign-in. It joins
the central session the next time it signs in.

## Checks after step 5

```sh
curl -s https://<api-host>/auth/sso/openid-configuration   # issuer is https://auth.chlatwork.com
curl -s https://<api-host>/auth/sso/jwks                    # one EC P-256 key with no "d" field
```

## Checks after step 6

Use a private window.

| Check | Expected |
| --- | --- |
| Open `https://expense.chlatwork.com/login` | Lands on `https://auth.chlatwork.com/login?...` with Google and Telegram |
| Sign in with Google | Returns to the Expense Tracker, signed in |
| Open `https://chlatwork.com/account` | Signed in with no click |
| Account → Settings → Your devices | One entry marked "This device" |
| Sign out on `chlatwork.com`, reload the Expense Tracker | Signed out there too |
| Sign in again with Telegram | Works; same account as before if the identities were linked |
| Open the Mini App from the bot | Signed in inside Telegram, no redirect to the sign-in host |
| `https://auth.chlatwork.com/tools/khmer-calendar` | Redirects to `https://chlatwork.com/...` |
| `https://auth.chlatwork.com/authorize?client_id=https://example.com&redirect_uri=https://example.com/x` | Error 400, no redirect |
| DevTools → cookies on an app host | `chlatwork_access_token` and `chlatwork_refresh_token` are HttpOnly with no leading-dot domain |

## Adding an application later

For a new subdomain or a separate domain served by the same website deployment:

1. Make the host live on the website as usual.
2. Add its exact origin to `SSO_CLIENT_ORIGINS` and to `FRONTEND_ADDITIONAL_ORIGINS`; restart the API.

A separate domain has no hint cookie, so its first sign-in takes one click. No provider console change is
needed, because provider buttons exist only on the sign-in host.

A site built on a different codebase can use the standard discovery document at
`https://auth.chlatwork.com/.well-known/openid-configuration`. Register it only if ChlatWork operates it:
see "Registered applications" in [architecture.md](architecture.md).

## Rollback

Choose the smallest step that fixes the problem.

| Problem | Action | Effect |
| --- | --- | --- |
| Sign-in through the sign-in host fails | Clear `NUXT_PUBLIC_DOMAINS_AUTH_ORIGIN`, redeploy the website | Every host shows its own Google and Telegram buttons again. Existing sign-ins keep working |
| The API misbehaves with SSO configured | Clear `SSO_ISSUER`, `SSO_CLIENT_ORIGINS`; restart | SSO endpoints answer 404. Sessions and sign-out keep working |
| The new API must be removed | Deploy the previous API, then run `database/rollbacks/2026-12-26-add-auth-sessions-and-sso.sql` | Everyone who signed in after the update signs in again. No account or user data is lost |

Do not run the rollback SQL while the new API is deployed: it would fail every refresh.

Rollback to per-host sign-in needs the product origins still present in the Google and Telegram consoles,
which is why they are kept.

## Replacing the signing key

Generate a new key, replace `SSO_SIGNING_PRIVATE_JWK`, restart the API. Sign-ins in progress during the
restart may need one retry. Nobody is signed out.
