---
status: accepted
summary: Haus Computer keeps one revocable login session per data root that authorizes only Computer management, through a Haus-owned device authorization flow. Each attached Server still issues its own Computer credential for execution.
read_when:
  - changing Haus Computer login, logout, attach, setup, or status
  - changing device authorization, Computer management credentials, or Clerk account switching
  - changing Computer attachment recovery
---

# ADR 0022: Computer Login Sessions Authorize Management

## Context

Attaching each Server took its own browser approval, and Haus Computer stored no human session.
Every new attachment meant another browser round trip, and recovery could not identify the person
at the machine.

## Decision

Haus Computer stores one active, revocable **login session** per data root, bound to one Haus
origin: a short-lived access token and a rotating refresh token in a mode-`0600` record. It
identifies one person and authorizes only Computer management: identity, Server and role
discovery, attachment and recovery, and Computer lifecycle. It cannot read Chats, act as an
Agent, or authenticate execution. Each attached Server issues its own Computer credential for
execution.

The CLI is `login`, `logout`, `attach`, `setup`, and `status`. `setup` logs in when needed,
attaches the Server, and starts the service; `attach` needs a usable login. An unauthorized saved
account fails with its identity and points to `login` and **Use another account**, never
silently replacing it.

Haus owns the device authorization protocol, because Clerk has no OAuth device grant. Clerk
authenticates the approving browser user. Haus issues the device code, verification URLs, expiry
and polling interval, one-time exchange, rotating refresh family, and revocation. A setup page
says **Computer connected** only once the attachment is durably recoverable on the machine.

## Consequences

- Later attachments need no browser.
- A locally persisted idempotency key closes the window between Server issuance and local
  credential storage, so a retry recovers the same attachment instead of duplicating it.
- Logout revokes the session and stops the service, and keeps every attachment and working
  folder; their credentials still allow an explicit local start.
