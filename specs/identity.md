---
summary: Human identity and membership contract. Canonical Haus User ids, Cloudflare Access subjects and verified-email aliases, browser and native sign-in, sessions, roles, invitations, and what keys human data.
read_when:
  - changing sign-in, Haus sessions, `users`, or verified emails
  - changing Server roles, invitations, membership removal, or handles
  - deciding what id keys a human-owned record
---

# Identity and membership

A human is a canonical Haus User (`users.id`, `usr_…`). Cloudflare Access is the external identity
provider. Names, avatars, and email are profile data and never choose or merge identities.

## Identity

- `users.id` keys memberships, authorship, reads, reactions, preferences, Computer management, and
  realtime authorization. The Server derives it from the persisted Haus session, never from client
  input.
- `users.auth_subject` holds the exact Cloudflare Access subject. It is unique and is never a Haus
  resource id.
- `user_verified_emails` holds the normalized verified-email aliases accepted for a user. Email can
  confirm an invitation; it never links an unknown subject to a user. `users.email` is a display
  snapshot.
- Admission needs both: the signed subject is already linked to a Haus User, and the assertion's
  verified email matches one of that user's aliases. Public signup, email-only lookup, fuzzy
  normalization, and provider-role claims never create or reassign a user.

## Sessions

- Browser sign-in starts at `/auth/start`, which binds short-lived state and a safe return route.
  `/auth/complete` accepts a fresh Access assertion and creates the Haus session
  (`apps/server/src/identity/`).
- Native sign-in uses Cloudflare Managed OAuth with PKCE S256. The Server brokers a one-use code to
  the exact callback and state the native client saved.
- Haus access tokens are short-lived and opaque. The Server stores only hashes and caps access at
  the assertion's expiry. Every resume needs a fresh assertion for the same subject and user; a
  resume credential (at most 14 days, `hausResumeLifetimeMs`) never authorizes a request alone.
- Sign-out revokes the session immediately and closes its WebSocket and SSE connections. Expiry has
  no grace period.
- The App sends only the Haus access token to Server APIs and sockets. Native clients keep
  Cloudflare and Haus resume credentials in Keychain or `safeStorage`; renderer code sees
  `AppSession` only.
- Computer login is a separate management credential whose owners reference canonical Haus ids.

## Membership

- A User may belong to many Servers. Identity never merges across Servers.
- Roles are `owner`, `admin`, and `member` (`packages/haus-api/src/member-authority.ts`, shared by
  Server and App). Owners and Admins hold administrative authority and manage invitations. A
  Server may have several Owners and must always keep one.
- An invitation is single-use and bound to an email. The invitee must sign in with a linked
  identity whose verified address matches it. Acceptance creates or resets the membership into a
  fresh Member stint joined to exactly `#all`.
- Removing a member revokes access immediately. Authored history stays on the User id.
- Each active membership may claim one handle. Human and Agent handles share one case-insensitive
  Server-scoped namespace.
- Channels are open to all members. A DM is visible to its human participants only. Every active
  Agent is an implicit DM peer for each active human membership; the first durable send
  materializes the Chat for that membership stint and Agent. This is API scoping, not encryption:
  the Owner holds the database.
