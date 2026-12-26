# Architecture

## The parts

There is still one website deployment (Nuxt on Vercel) and one API (NestJS on Railway). No new service,
database or paid product is added. `auth.chlatwork.com` is one more hostname on the existing website
deployment that serves only sign-in.

```mermaid
flowchart LR
  subgraph Browser
    A[App host<br>expense.chlatwork.com]
    S[Sign-in host<br>auth.chlatwork.com]
  end
  A -- "1 authorization request (PKCE, state, nonce)" --> S
  S -- "2 code" --> A
  A -- "3 code + verifier" --> API[NestJS API]
  S -- "session check, code issue" --> API
  API --> DB[(PostgreSQL<br>auth_sessions, refresh_tokens,<br>sso_authorization_codes)]
```

| Path | Responsibility |
| --- | --- |
| `api/src/auth/sso/` | The OpenID Connect provider: client registry, codes, token exchange, ID tokens, discovery |
| `api/src/auth/auth.service.ts` | Sessions: created at sign-in, extended on refresh, revoked on sign-out |
| `api/src/auth/jwt.strategy.ts` | Rejects an access token as soon as its session ends |
| `app/lib/sso.ts` | Pure rules shared by the website routes and their tests |
| `server/routes/authorize.get.ts` and `.well-known/` | Provider endpoints, served only on the sign-in host |
| `server/api/auth/sso/` | An application's side: start the flow, receive the code |
| `server/middleware/sso-session.ts` | Silent sign-in for returning visitors |
| `app/components/account/AccountSessions.vue` | The device list |

## Sessions

A **session** is one sign-in on one browser. Signing in with Google or Telegram on the sign-in host creates
it. That host's own HttpOnly cookies are the *central session*; there is no separate central cookie.

Every application that joins receives its own access and refresh tokens, stored in its own host-only
HttpOnly cookies. All of them carry the same session ID. Nothing is shared between hosts except that ID in
the database.

- Session cookies have no `Domain` attribute. `expense.chlatwork.com` cannot read `chlatwork.com`'s cookies.
- Tokens never reach a script: the website server holds them and forwards requests, as before.
- A session lasts 30 days from its last refresh, the same lifetime sign-ins had before.

## Signing in

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as App host
  participant S as Sign-in host
  participant API as API
  B->>A: /api/auth/sso/start?redirect=/account
  A->>B: flow cookie (state, PKCE verifier, nonce), redirect
  B->>S: /authorize?client_id, redirect_uri, state, nonce, code_challenge
  S->>API: is this client and redirect URI registered?
  alt signed in on the sign-in host
    S->>API: issue a code for this session
  else not signed in
    S->>B: sign-in page (Google or Telegram), then back to /authorize
  end
  S->>B: redirect to the app with code, state, iss
  B->>A: /api/auth/sso/callback
  A->>API: code + verifier + client_id + redirect_uri
  API->>A: access token, refresh token, ID token
  A->>B: host-only HttpOnly cookies, redirect to /account
```

Checks, in order:

| Check | Where | Stops |
| --- | --- | --- |
| Client and redirect URI are registered, by exact string | API, before anything is redirected | Codes or errors sent to an attacker's site |
| `response_type=code`, `code_challenge_method=S256`, state present | Sign-in host | Implicit flow, plain PKCE, missing state |
| Code is single-use, 60 seconds, stored only as a hash | API | Replay; a database leak revealing live codes |
| Verifier matches the challenge; client and redirect URI match the code | API | A stolen code redeemed by someone else |
| `state` matches the flow cookie; `iss` is our sign-in host | App host | Forged or mixed-up responses |
| ID token `nonce`, `aud`, `iss` and `sub` match | App host | A token minted for another request or app |

A second use of a code means it leaked, so the API also deletes the tokens the first use obtained.

## Silent sign-in

A person who is signed in centrally should not have to click anything on another app. The app cannot see
the central session, so it has to ask, and asking costs a redirect to the sign-in host and back.

Redirecting every anonymous visitor would slow first visits and send crawlers through the sign-in host.
So an app asks only when all of these hold:

- The request is a real page navigation (`Sec-Fetch-Dest: document`, `Sec-Fetch-Mode: navigate`).
- This host has no session cookies.
- The hint cookie is present.
- This host has not asked in the last 10 minutes.

The request uses `prompt=none`: the sign-in host answers from its session or returns `login_required`. It
never shows a page. If the answer is no, the visitor continues as a guest and the stale hint is removed.

### The hint cookie

`chlatwork_sso_hint=1` on the domain in `NUXT_SSO_HINT_COOKIE_DOMAIN` (for example `chlatwork.com`).

- It is **not a session cookie**. Its value is the constant `1`. It names nobody and grants nothing; setting
  it by hand gains an attacker one wasted redirect.
- It is set at sign-in on the sign-in host and removed at sign-out.
- It is optional. Without it, apps still sign in without a password prompt, but need one click on
  "Sign in" or a visit to a page that requires an account.
- A host outside that domain (a future separate domain) never receives it, so it always uses the one-click
  path. Browsers offer no way for unrelated domains to detect a session without a redirect.

## Signing out

```mermaid
flowchart TD
  L[Sign out on any app] --> R[API marks the session revoked]
  R --> T[Deletes every refresh token and unused code of that session]
  R --> J[Next request from any app: access token rejected]
  J --> C[That app clears its cookies and shows signed out]
```

- **Across applications:** signing out anywhere revokes the session. Other apps notice on their next request.
- **One device:** Account → Settings → Your devices → Sign out.
- **All devices:** same place. It also removes sign-ins made before sessions existed.
- A disabled account (`isActive = false`) is rejected on every request, as before.

Other open tabs are not notified in real time. They show signed out when they next call the API.

## The sign-in host

`auth.chlatwork.com` shows only `/login`. Every other page redirects to the main site. It is never indexed.

| Endpoint | Purpose |
| --- | --- |
| `GET /authorize` | Authorization endpoint |
| `POST /token` | Token endpoint for standard client libraries |
| `GET /userinfo` | Profile for a Bearer token. Cookies are not accepted here |
| `GET /.well-known/openid-configuration` | Discovery |
| `GET /.well-known/jwks.json` | Public key for verifying ID tokens |

ChlatWork's own apps redeem codes server-to-server and never call `/token` or `/userinfo` from a browser.

## Registered applications

An application is its exact origin, for example `https://expense.chlatwork.com`. That string is its
`client_id`. Its only redirect URI is `<origin>/api/auth/sso/callback`. The list is `SSO_CLIENT_ORIGINS`.

Applications are **first-party only**. The token exchange returns a ChlatWork API token for the signed-in
account, so a registered origin can act as that person. Do not register a site ChlatWork does not operate.

## What did not change

- Accounts, linked Google and Telegram identities, and all user data. No row is rewritten.
- The Telegram Mini App signs in on the host Telegram opened, because its login data exists only there.
- Google account linking from the Mini App.
- Preview deployments are not registered applications and keep their own sign-in.
- The Expense Tracker vault. Sign-in never touches encryption keys; see `docs/encryption/`.

## Known limits

| Item | Detail |
| --- | --- |
| Tokens from before the update | No session ID, so they are not listed as devices and are not ended by another app's sign-out. They work until they expire (up to 30 days) or the person uses "Sign out of all devices" |
| Device names | Browser and system only, such as "Chrome on Mac". No IP address or location is stored |
| Rate limits | Counted per API process, as elsewhere |
| Key rotation | One signing key at a time. Replacing it invalidates ID tokens up to five minutes old, never sessions |
| Real-time sign-out | Other tabs learn on their next API request |
