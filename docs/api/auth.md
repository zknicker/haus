---
summary: Authentication boundaries for people, the runner, Computers, Agents, and model providers. The Cloudflare Access sign-in for browser and native clients, Haus sessions, realtime authentication, and where each secret lives.
read_when:
  - changing Cloudflare Access identity, Server authorization, Computer credentials, or runner access
  - changing secret custody or model-connection credentials
  - changing the browser or native sign-in flow
  - changing how App WebSockets authenticate, refresh, or close
---

# Auth

| Boundary | Credential and authority |
| --- | --- |
| Person → Server | A short-lived opaque Haus session, plus membership and role checks on every operation |
| Sign-in → Haus session | A fresh Cloudflare Access assertion for the exact Haus identity |
| Runner → Server | `HAUS_RUNNER_TOKEN` opens the runner socket and does nothing else |
| Agent run → Server | A per-run credential the Server mints for one Agent and run, revoked when the run settles. Only the runner's per-run loopback proxy (`apps/runner/src/haus/haus-proxy.ts`) holds it; each `haus` call gets a one-call token for that proxy |
| Computer setup → Server | A machine-local Computer login session, with setup authority only |
| Computer attachment → Server | A revocable credential scoped to one Server Computer |
| Runner → model provider | A model connection the Server holds sealed and sends to the runner in memory ([Model connections](../../specs/model-connections.md)) |
| Outside system → Trigger | A per-Trigger bearer secret ([Triggers](triggers.md)) |

## Haus sessions

Cloudflare Access protects only `/auth/complete` and `/auth/session`. The Server verifies the
signed assertion, resolves it to one canonical Haus User, and mints opaque session credentials.
The assertion never reaches tRPC, a Computer, an Agent, or a provider.

- The Server stores only hashes of access and resume tokens. Lifetimes are
  `hausAccessTokenLifetimeMs` and `hausResumeLifetimeMs` in
  `apps/server/src/identity/haus-sessions.ts`, and access never outlives the assertion.
- A resume has no authority of its own: every resume needs a fresh assertion for the same subject
  and User.
- Sign-out revokes the session at once and closes its WebSocket and SSE connections. Access expiry
  closes them with no grace period.

## Browser flow

`GET /auth/start` creates a one-use intent and a short-lived state cookie, then redirects through
Cloudflare to `/auth/complete`, which checks the state, a fresh assertion, and the intent before
setting the HttpOnly resume cookie. The browser then reads `AppSession` from `GET /auth/session`.
That request and `POST /auth/logout` must carry `X-Haus-Session-Request: 1` and same-origin
provenance; the Server refuses cross-origin and cross-site requests. Production cookies are
`Secure`, `HttpOnly`, `SameSite=Lax`, and `__Host-` prefixed. Development scopes cookie names by
Server port so parallel worktrees never share one.

## Native flow

Native clients use PKCE with Cloudflare's Managed OAuth. `GET /auth/config` returns the issuer,
client id, and broker callback. The Server stores the intent, and `/auth/callback` forwards only the
code and the original state to the exact stored callback. The client exchanges the code with
Cloudflare itself, keeps Cloudflare credentials in `safeStorage` or the Keychain, and trades the
access credential for `NativeAppSession` at `POST /auth/session`. Cloudflare credentials and the
Haus resume token never enter a renderer. The desktop App keeps retrying a temporary refresh
failure while its native credential lasts, and stops on confirmed revocation.

## Realtime

The App sends its Haus access token as `Authorization: Bearer` for HTTP and as `sessionToken` in
WebSocket connection params. The first operation binds a socket to one User and session.
`session.refresh` accepts a rotated token only for that same session. The Server checks the token
at each operation, closes sockets at expiry, and rechecks membership on each realtime delivery.
Client caches are scoped by `user.id`, and sign-out clears them.

## Where secrets live

- The Server stores Computer, runner, MCP, model-connection, and OAuth secrets.
- A signed macOS Computer keeps its attachment credential in a login Keychain item that only
  `haus-computer` reads without a prompt. Development builds, tests, and Linux use a mode-`0600`
  file. A locked Keychain leaves the daemon waiting, and `haus-computer status` says so.
- The Computer Secrets 1Password token is the one secret the App hands to a Computer, relayed once
  in memory ([Computer Secrets](../features/computer-secrets.md)).

Never put secrets in messages, prompts, logs, execution reports, e2e fixtures, checked-in env
files, or the App cache.
