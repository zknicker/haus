---
status: accepted
summary: A Trigger is an Agent-owned, anchored, authenticated inbound wake. A `webhook` Trigger is a private URL plus a bearer secret whose payload the Server stores and relays but never interprets; a `github` Trigger is fed by the Haus GitHub App. Triggers have no schedule and are not MCP connections.
read_when:
  - adding or changing inbound wakes, webhooks, callbacks, or any outside-event surface
  - deciding whether work is a Reminder (time) or a Trigger (outside event)
  - changing how the Server bounds, stores, and relays untrusted third-party payloads
---

# ADR 0027: Triggers Are the Inbound Stimulus Primitive

## Context

Agents waiting on outside events had to poll or ask people to relay them. Reminders cover time,
and MCP connections cover outbound tool calls. Nothing covered an outside system waking an Agent.

## Decision

A Trigger is an Agent-owned, anchored, authenticated inbound wake. The Server owns it and fires
it while the Agent's machine is offline. A fire rides the agent inbox, so it is durable, and it
writes nothing to the anchored Chat ([ADR 0026](0026-automation-provenance-rides-the-agents-message.md)).
If the Agent has something to say, it sends an ordinary message citing the fire as its cause.

- **Kinds.** `kind` is a stored column, a wire enum, a CLI flag, and an App picker.
  - `webhook`: an outside system POSTs to `/api/triggers/:triggerId` with the Trigger's bearer
    secret. The Server stores the body verbatim up to 65,536 bytes and hands the Agent an
    excerpt marked as untrusted data. It never interprets the payload: no JSONPath, templating,
    or filters.
  - `github`: fed by the Haus GitHub App's webhook, with no URL or secret. The Server matches it
    against a closed, typed event allowlist and stores a trimmed projection
    ([ADR 0045](0045-github-is-a-built-in-connection.md)).
- **No schedule, ever.** Time-based work is a reminder. Outside-event work is a Trigger.
- **People and Agents both author Triggers** over the same rows. Owners and Admins manage them in
  the App; an Agent manages its own with `haus trigger`. The owning Agent is always the one that
  wakes. An Agent-created Trigger anchors on the message where someone asked for it; a
  person-created one anchors on a Chat.
- **Secrets** are minted at create and rotate, shown once, and stored only as a SHA-256 hash. A
  test fire runs the real fire path without a secret.
- **Removal is logical.** It disables the Trigger and retires queued wakes. Fire history stays
  readable until each fire's 30-day retention ends.

## Consequences

- Unknown Trigger ids and bad secrets both answer `401`, so the endpoint never reveals whether a
  Trigger exists.
- A fire whose Agent is inactive or whose anchor is no longer writable disables the Trigger.
- Trigger wakes count toward the Agent's chain budget, so an Agent cannot loop on its own
  Trigger.
- Haus does not build a provider registry, a payload predicate engine, scripts on Triggers,
  multiple endpoints per Trigger, or an idempotency ledger for Trigger commands. Each waits for a
  product need.
