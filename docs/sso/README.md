# Single sign-on

One sign-in on `auth.chlatwork.com` covers every registered ChlatWork application in the same browser.
It uses OpenID Connect with the authorization code flow and PKCE.

**Status:** implemented and tested locally. Not deployed. Off until `NUXT_PUBLIC_DOMAINS_AUTH_ORIGIN`
(website) and `SSO_ISSUER` (API) are set. While they are empty, every host keeps its own sign-in exactly as
before.

| Document | Read it for |
| --- | --- |
| [architecture.md](architecture.md) | How sign-in, sessions and sign-out work, and why |
| [deployment.md](deployment.md) | Settings, DNS, provider consoles, release order, checks and rollback |
| [testing.md](testing.md) | Running the tests and trying the flow locally |

## What a person sees

| Action | Result |
| --- | --- |
| Signs in on any ChlatWork app | Sent to `auth.chlatwork.com`, chooses Google or Telegram once |
| Opens another ChlatWork app, same browser | Signed in with no click and no page shown |
| Opens an app on a future separate domain | One click on "Continue to sign in"; no account prompt |
| Signs out anywhere | Signed out of every app in that browser, at once |
| Account → Settings → Your devices | Lists signed-in browsers; sign one out, or all of them |
| Opens the app inside Telegram (Mini App) | Signed in by Telegram on that host, as before |

## Major changes

| Change | Why | Cost or limit |
| --- | --- | --- |
| Sessions (`auth_sessions`) | Something to share between apps and to revoke | One extra indexed lookup per API request |
| Access tokens carry the session ID | Sign-out takes effect at once, not after 15 minutes | Tokens issued before the update have none and keep the old behaviour until they expire |
| Sign-out ends the whole session | "Logout across applications" | Signing out of one app signs out of all of them; there is no per-app sign-out |
| Provider buttons only on the sign-in host | One place holds the Google and Telegram setup | An app's own login page forwards to the sign-in host |
| Optional hint cookie on `.chlatwork.com` | Signs returning visitors in silently without redirecting first-time visitors or crawlers | Works only for hosts under that domain; see [architecture.md](architecture.md#the-hint-cookie) |
