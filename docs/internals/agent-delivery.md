---
summary: How the Server delivers inbox work to the runner and why. The durable inbox, accepted/served/seen states, exact visibility, the delivery ledger, the automation chain budget, failure backoff and the wake pause, and the runner's turn lifecycle.
read_when:
  - changing Server-to-runner Agent delivery, busy notices, or steering
  - changing accepted, served, or seen semantics, or the retained delivery ledger
  - changing which visibility writes start and end chat engagement
  - changing automation chain limits or turn failure retry policy
  - changing runner session lifecycle, Stop, Restart, or reset
---

# Agent delivery

The product contract lives in [Agent Inbox](../../specs/inbox.md),
[Sessions](../../specs/sessions.md), and [Runtime drivers](../../specs/runtime-drivers.md). This
doc explains how the Server and the runner implement it and which invariants hold across them.

## Ownership

- The Server owns canonical Chats, the durable inbox (`agent_inbox`), exact model visibility, the
  `seen` boundary, the per-Agent run slot (`agent_delivery`), the chain budget, and the failure
  policy (`apps/server/src/agent-delivery/`).
- The runner owns each Agent's session, its local inbox copy, the turn, and the `haus` CLI proxy
  (`apps/runner/src/turn/`, `apps/runner/src/haus/`). It never sees a Server secret. It holds a
  per-run credential that the Server can revoke.
- A Computer runs only the turn's machine tools. It owns no inbox, session, or turn.

## The inbox is durable before anything else happens

A human message enqueues its inbox item in the same transaction that commits the message, so a
committed message can never lose its wake. The send never dispatches a turn itself. The nudge
after commit is fire-and-forget, because the retry sweep and runner reconnect recover anything it
misses.

`agent_delivery` holds one row per Agent: the Stop flag and the single in-flight run. One Agent
runs one turn at a time, and different Agents run concurrently. There is no machine-wide queue.

A dispatch, under the Server row lock, drains one Chat's queued items into a run, freezes its
configuration, and sends `runner-start`. A resend always reuses the run id, and the runner dedupes
on it and replays a settled run's summary instead of running it again.

## Accepted, served, seen

Each item moves `queued → accepted → served → seen`:

- **accepted**: attached to a run the runner stored. It is not proof the model saw anything. An
  accepted run that dies before settling replays at least once. A duplicate effect is better than
  silently dropping unseen human work.
- **served**: the model pulled it through `haus message check`, or the run's own prompt carried
  it.
- **seen**: settlement proved the model saw it. Settlement is the only consumption authority. A
  failed turn advances `seen` only when a durable Agent send proves the model handled the prompt.

Requeueing an unsettled run returns its items to `queued`.

Settled rows stay as `seen` with `settled_run_id`, a ledger behind `agent.deliveries`, because a
turn that read a message and answered nothing is provable only from a retained row. Live reads
filter on `state = 'queued'` and partial indexes, so the ledger never slows the queue.

## What the model sees

The Server sends structured inbox rows. The runner renders them (`packages/agent-prompt`), so one
formatter owns the model-visible shape. Message bodies enter the model only through
`haus message check`, history, a composed start drain, or the typed attention lane for work that
is not a Chat message (a greeting, a fire, a claim assignment).

The Server marks which rows may ride in the start prompt: `drainItemIds` always and
`warmDrainItemIds` only when the session resumes. The Server parks sessions between turns and
cannot know whether the next turn resumes, so the runner picks the lane and attests what it
composed before the model streams. That receipt records exact visibility without serving the rows,
so a resend computes the same drain and the freshness hold never re-shows what the prompt carried
([ADR 0034](../adr/0034-addressed-messages-ride-the-wake.md)).

A busy Agent gets a content-free notice. The runner steers it into the running turn only at a
completed tool boundary with no other call in flight, and acknowledges only when the harness
accepted it. A notice that the harness refused, or that a Stop cancelled, stays pending and wakes
the Agent again after settlement.

Typing in a Chat is engagement derived from exact visibility of unanswered human messages, ended
by a committed send or turn end ([ADR 0035](../adr/0035-chat-engagement-shows-as-typing.md)).
Inbox work attached to a run does not show as typing.

## Fires and other non-message work

A reminder or Trigger fire writes no Chat message
([ADR 0026](../adr/0026-automation-provenance-rides-the-agents-message.md)). Its inbox item is
keyed by the fire. An idle Agent gets the envelope in its first prompt, and a busy one gets a
notice. The only way a fire reaches the transcript is the Agent's own send with `--cause`, which
the Server validates and records as provenance.

A claim assignment is its own item keyed by the assignment, pointing at the one canonical claim
message, so neither system needs a delivery-bypass flag. A background sub-agent that finishes
while the Agent is idle asks the Server for a wake (`subagent` source), which the chain budget and
Stop can refuse.

## Chain budget

Sixteen consecutive drains of automation-only work (Agent messages, Trigger fires, Trigger
problems, sub-agent wakes) are allowed. The next one waits for human input. Human input resets the
counter on arrival, and any drain with other work resets it at settlement. A drain more than 30
minutes after the last one restarts from zero below the ceiling, so spaced, legitimate fires never
add up. An exhausted chain never times out on its own. Loops through GitHub or a webhook are
tight, so they reach the ceiling.

## Failures

Every failed or interrupted turn except a rate limit counts toward the failure streak and backs
off from 5 seconds to 60 seconds. Rate, usage, and capacity limits back off from 10 seconds to 5
minutes and never count, so a long usage limit parks the Agent without pausing it.

The Server pauses automatic wakes when one failure fingerprint repeats three times, after five
counted failures in a row, or at once for authentication, invalid configuration, or oversized
input, which retrying cannot fix. A pause probes after 1 hour, then 4, then every 24. Any
completed run clears it. A human message, Start, Restart, a reset, or a configuration change lifts
it at once. Automation never lifts it. Only the failure kind, a stable code, and a fingerprint
hash cross to the Server. Raw failure text stays in the runner's logs.

## Session lifecycle on the runner

Each Agent has one session that spans every Chat and never rotates for age
([ADR 0011](../adr/0011-agents-own-one-global-session.md)). A settled turn parks the session for
the next delivery. A runner restart resumes from the stored state on its persistent volume.

- **Stop** sets the durable flag, revokes the live run's credential, cancels the turn, and requeues
  its work. A Stopped turn settles before its session parks, so the parked state never holds a
  turn the next prompt cannot restart. The next resumed prompt says Haus interrupted it.
- **Restart** stops any live run, clears the Stop flag, and resumes the same session.
- **Session reset** starts a new generation and keeps Drive. A runtime or model change is a
  reset, applied after any live run settles. A resume the harness rejects discards only that state and cold-starts once.
- Every accepted turn composes current instructions as the request's system prompt, so a changed
  prompt takes effect on the next turn without a reset
  ([Sessions](../../specs/sessions.md#instruction-updates)).
