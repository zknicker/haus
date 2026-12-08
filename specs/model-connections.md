---
summary: Model connections contract (ADR 0057 decision 8). The Server holds Agents' model logins, sealed at rest, several per provider; the Owner manages them in Settings → Models; each Agent uses one, defaulting to the first. The runner receives them in memory, runs device sign-ins, rotates refresh tokens by compare-and-swap, and reports status and plan capacity.
read_when:
  - changing Settings → Models connections, sign-in dialogs, or the Agent's connection picker
  - changing how the Server stores, encrypts, or resolves model logins
  - changing the runner model-connection, sign-in, credential, status, or capacity frames
  - changing HAUS_SECRETS_KEY or sealed secrets
  - changing plan capacity per connection
---

# Model connections

An Agent's model login is a model connection: one account's access to one provider, held by the
Server and configured in the App
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) decision 8).
Frames and schemas are `packages/haus-api/src/model-connections.ts`.

## Providers

Claude (paste a `claude setup-token`), ChatGPT (device-code sign-in), xAI (device-code sign-in with
SuperGrok or X Premium, or an API key), Gemini (API key), and OpenRouter (API key).
`modelProviderFor(modelId)` is the one rule that maps a model to its provider.

## Storage

- Connections belong to a Server. A provider holds several, each with a unique label, in order; the
  first is its default.
- Status is `ready` or `failed` with the provider's detail. A connection is `ready` until a provider
  refuses it.
- The credential is sealed with AES-256-GCM under `HAUS_SECRETS_KEY` in a versioned, key-id
  envelope so the key can rotate. Nothing returns a credential, or any hint of one, to the App.
- Without `HAUS_SECRETS_KEY` the Server refuses to store a connection and sends the runner none. It
  does not fail at boot.
- A web search switch turns on the provider's own search for ChatGPT, xAI, Gemini, and OpenRouter,
  starting on ([web reach](runtime-drivers.md#web-reach)). Claude keeps its native search outside
  it.
- An on switch (Owner only, `modelConnections.setEnabled`) keeps an off connection stored but never
  resolved or sent to the runner.
- An Agent stores an optional connection id. Removing that connection clears it.
- Reconnect replaces the credential in place: the connection keeps its id, label, order, switches,
  and every Agent's choice; its `credentialVersion` rises and its status returns to `ready`.

## Who can do what

- The Owner adds, renames, reorders, reconnects, switches, and removes connections.
- Every member sees each connection's provider, label, default, status, and switches.
- Choosing an Agent's connection follows the authority that configures the Agent.

## Resolution

At run start the Server picks the Agent's connection if it is set, on, and serves the model's
provider; otherwise that provider's first connection that is on; otherwise none. It sends the
choice as `runner-start.modelConnectionId`. The runner never picks. A run with no connection, or
one the runner does not hold, fails before any model call as an access failure: "No <provider>
connection. Connect one in Settings → Models."

The Agent profile and hover card warn about a missing, failed, or off connection, beside any wake
pause, never instead of it.

## The runner

- **Snapshot.** The Server sends `runner-model-connections` after hello and after every change,
  with every enabled connection's credential opened. The runner keeps it in memory and never writes
  a credential to disk or reads one from its environment.
- **Claude.** The run's setup-token goes into that launch's environment and is part of the
  warm-process launch key.
- **Pi.** Each connection has its own credential store. Refresh tokens are single-use, so a rotated
  credential is the only good copy until the Server stores it:
  - The runner uses a refreshed token at once, holds it as a pending rotation, and sends
    `runner-connection-credential` with `previousRefresh` and `baseVersion`.
  - The Server locks the row and stores it only if its refresh token still equals
    `previousRefresh`, then acks `stored`, `superseded`, or `failed` before any snapshot. A resent
    rotation already stored acks `stored` again.
  - A snapshot never replaces a pending rotation or a newer local version. The runner clears a
    rotation only on `stored` or `superseded`, resends after `failed` with backoff and on every
    reconnect, and sends one rotation at a time per connection through that connection's queue.
- **Status.** `runner-connection-status` reports `failed` when a turn ends in an access failure and
  `ready` once a turn reaches the model again, changes only.
- **Sign-in** runs through the runner, which holds Pi's providers. The runner sends the device link
  and code, then the credential or the failure; the Server seals and stores it, or replaces the
  named OAuth connection of the same provider in place.
  - Finish and cancel are one serialized transition: a finish moves the sign-in to `storing` before
    any write; a cancel before that discards the credential; a cancel during `storing` is refused.
  - With no runner attached, a sign-in answers at once. A pending sign-in expires after 15 minutes.

## Plan capacity

The runner reads each plan connection's capacity and sends `runner-connection-capacity`, tagged
with the `credentialVersion` it read with. Settings → Models shows the 5-hour and weekly windows.

- **ChatGPT** is polled (`@haus/codex-usage`): a one-minute sweep reads each connection whose last
  read is 15 minutes old or whose credential changed, and right away after a turn marks it failed.
  Reads run one at a time per provider. An expired access token is not refreshed for a read.
- **Claude** has no polled reader: a setup-token lacks the scope Anthropic's usage endpoint needs.
  The runner forwards the CLI's `rate_limit_event` windows for the connection the session launched
  with, so a reading is as fresh as the last turn.
- **SuperGrok and API keys** have no capacity.
- **Failures.** A failed read sends nothing and never changes status. A `429` holds that provider's
  reads for `Retry-After` (15 minutes default, at most an hour). A `401` or `403` stops reading that
  connection for 6 hours or until its credential changes.
- **Storage.** The Server drops a reading whose version is not the stored credential's, shows
  `capacity: null` when nothing was read or the reading is over 6 hours old, omits windows whose
  reset passed, and announces an update only when what the list shows changes. Replacing a
  credential clears it.
